# Sincronización con el directorio (T-13, HU12)

El directorio de la empresa (Active Directory) se simula con la tabla `dbo.tb_usuario_ad_staging` del taller.
Quien está ahí trabaja en MSC. El sistema nuevo se mantiene al día con él de dos formas:

| Vía | Cuándo | Qué hace |
|---|---|---|
| **Aviso del directorio** (D-12) | Al momento | `POST /api/directorio-simulado/ingresos` (alta) y `POST /api/directorio-simulado/desvinculaciones` (baja, ver [BAJAS-Y-SESIONES.md](BAJAS-Y-SESIONES.md)) |
| **Revisión periódica** | Cada 10 minutos, solo en la Windows 1 | Respaldo por si se perdió un aviso: compara el directorio con `rbac.colaborador` |

## Qué hace cada sincronización

Todo queda en una fila de `rbac.ejecucion_sincronizacion` (origen `SONDEO`, `EVENTO` o `MANUAL`).

1. **Altas (CP-05).** Quien está en el directorio y no en el sistema queda como colaborador **ACTIVO, sin cuenta ni
   permisos**. Desde ese momento puede pedir acceso en el portal (HU15). Si no existía en el legado, se crea en
   `dbo.tb_usuario` sin clave legada. Cada alta queda en la bitácora como `ALTA_POR_DIRECTORIO`.
   Quien no tiene correo en el directorio no se da de alta (no podría recibir el enlace de activación) y se cuenta en el motivo.
2. **Datos.** Si el directorio cambió el nombre, el correo o el departamento de alguien activo, se actualizan.
3. **Bajas por ausencia (CP-06).** Quien sigue activo en el sistema pero ya no está en el directorio se da de baja
   con la misma baja completa del aviso (perfiles cerrados, excepciones revocadas, permisos y sesiones fuera,
   legado no vigente). En la bitácora queda `BAJA_POR_DIRECTORIO` con origen `SONDEO`.
4. **Freno de seguridad (CP-31).** Si el directorio llega vacío, si faltarían más de 10 personas en una ejecución, o
   más del 5 % de los activos, **no se da de baja a nadie**: la fila queda con `frenada = 1` y el motivo, y la API
   deja una advertencia en su registro. Ejemplo del informe: AD devuelve 40 de 100 activos → se frena.

   Siempre pasa al menos una baja (`BajasSinFreno = 1`): con los 7 colaboradores de los datos de prueba, una sola
   baja ya es el 14 %, y sin esto CP-06 nunca ocurriría. En un directorio de 100 personas se frena desde la 6.ª.

La revisión periódica está apagada por defecto y `3-desplegar-api.ps1` la enciende solo en la Windows 1 (`api1`),
igual que la inicialización de la base. Si se encendiera en las dos, un candado de SQL Server (`sp_getapplock`)
igual haría que sincronice una sola a la vez.

## Configuración

| Variable | Por defecto | Para qué |
|---|---|---|
| `Directorio__Sondeo__Habilitado` | `false` (`true` en api1, lo pone `3-desplegar-api.ps1`) | Encender la revisión periódica |
| `Directorio__Sondeo__IntervaloMinutos` | `10` | Cada cuánto se revisa (RNF-13: 10 minutos) |
| `Directorio__Sondeo__EsperaInicialSegundos` | `30` | Espera al arrancar, para que la base termine de inicializarse |
| `Directorio__PorcentajeMaximoBajas` | `5` | Freno: porcentaje máximo de activos que puede faltar |
| `Directorio__BajasSinFreno` | `1` | Bajas por ausencia que pasan siempre, aunque superen el porcentaje |
| `Directorio__MaximoBajasPorEjecucion` | `10` | Freno: máximo de bajas por ausencia en una ejecución |
| `DirectorioSimulado__Habilitado` | `false` (`true` en el servidor de evaluación) | Enciende las API simuladas del directorio |

## API simulada del directorio (solo Administrador TI)

| Ruta | Cuerpo | Respuesta |
|---|---|---|
| `POST /api/directorio-simulado/ingresos` | `{ usuario, nombre, correo, departamento?, agencia? }` | `202` con el resultado de la sincronización. `400 ERR-03` datos inválidos, `409 ERR-02` ya está en el directorio |
| `POST /api/directorio-simulado/sincronizar` | — | `200` con el resultado. `409 ERR-05` si la otra instancia está sincronizando |

Resultado: `{ ejecutada, activosEnDirectorio, altas, actualizados, sinCorreo, bajas, frenada, motivo, nuevos }`.
Con `DirectorioSimulado:Habilitado = false` las dos rutas responden `404`.

## Cómo probarlo

1. **CP-05.** Con `rsalas`, en la consola del navegador del portal:
   ```js
   await fetch('/api/directorio-simulado/sincronizar', { method: 'POST' }).then(r => r.json())
   ```
   En los datos de prueba, `nuevo01` está en el directorio y no en el sistema: aparece en `nuevos`. Después
   `nuevo01` puede pedir acceso (CP-01).
2. **Alta por aviso.** `POST /api/directorio-simulado/ingresos` con
   `{ "usuario": "nuevo02", "nombre": "Nuevo Dos (demo)", "correo": "nuevo02@example.com", "departamento": "Operaciones" }`.
3. **CP-06.** Quitar a alguien del directorio sin aviso (en SQL Server:
   `DELETE dbo.tb_usuario_ad_staging WHERE dc_usuario = 'jperez'`) y sincronizar: queda DESACTIVADO, sin permisos
   ni sesiones.
4. **CP-31.** Copiar el directorio, dejar solo 2 personas y sincronizar: `frenada = true` y nadie se da de baja.
   Volver a cargar el directorio desde la copia.

```sql
SELECT TOP 5 * FROM rbac.ejecucion_sincronizacion ORDER BY id_ejecucion DESC;
SELECT TOP 5 * FROM rbac.evento_auditoria WHERE tipo_evento IN ('ALTA_POR_DIRECTORIO', 'BAJA_POR_DIRECTORIO')
ORDER BY id_evento DESC;
```

> Los 1.000 colaboradores sintéticos de la prueba de carga (`tests/carga/datos-sinteticos.sql`) no están en el
> directorio: mientras estén cargados, el freno detiene las bajas por ausencia. Es lo esperado; al borrarlos con
> `borrar-datos-sinteticos.sql` todo vuelve a la normalidad.
