# Bajas y cierre de sesiones (T-13, T-17)

Cómo deja de tener acceso una persona que sale de MSC. Responde a lo que pidió el profesor en la entrevista de la
EVA 3 (preguntas 4 y 5): **dos API**, una que simula el aviso del directorio y otra para la baja manual.

## Las dos vías

| Vía | Cuándo | Ruta | Quién queda en la bitácora |
|---|---|---|---|
| 1. Aviso del directorio (simulado) | Lo normal: RR. HH. avisa a TI antes de la salida, TI desactiva a la persona en AD y AD avisa al sistema | `POST /api/directorio-simulado/desvinculaciones` | `PROCESO_SINCRONIZACION` (evento `BAJA_POR_DIRECTORIO`, con el administrador que simuló el aviso en el detalle) |
| 2. Baja manual | El aviso de RR. HH. no llegó a tiempo | `POST /api/colaboradores/{usuario}/baja` | El administrador (evento `BAJA_MANUAL`) |

Las dos son solo para **ADMINISTRADOR_TI** y hacen lo mismo, **al instante** y en una sola transacción de SQL Server:

1. El colaborador queda `DESACTIVADO` y su cuenta del portal `DESACTIVADA` (ya no puede ingresar).
2. Sus perfiles se cierran con fecha de término (nunca se borran) y sus excepciones pendientes o aprobadas quedan `REVOCADA`.
3. Se borran sus permisos efectivos (`rbac.permiso_efectivo`), que son los que leen las aplicaciones.
4. En el legado, `dbo.tb_usuario.dm_vigente` pasa a `N`. **`dg_password` no se toca**, porque otra aplicación la lee.
5. Se encola el cambio para Redis (`rbac.cambio_pendiente`) y se registra el evento en la bitácora.
6. Por el directorio, además: sale de `dbo.tb_usuario_ad_staging` y queda una fila en `rbac.ejecucion_sincronizacion`.

Después de guardar, se **cierran sus sesiones abiertas en los dos servidores** y se borra su copia de permisos en Redis,
sin esperar los 10 minutos de la caché.

## 1. Aviso del directorio (simulado)

```http
POST /api/directorio-simulado/desvinculaciones
{ "usuario": "lrojas", "fecha": "2026-12-09" }
```

`fecha` es opcional (la fecha de salida que informa el directorio; queda en la bitácora). La baja rige de inmediato.

| Respuesta | Cuándo |
|---|---|
| `202` `{ usuario, estado: "DESACTIVADO", perfilesCerrados, excepcionesRevocadas, permisosQuitados }` | Correcta |
| `404` ERR-01 | El usuario no existe en el sistema |
| `409` ERR-02 | Ya estaba dado de baja |
| `404` sin cuerpo | La simulación está apagada. Viene apagada por defecto; se enciende con `DirectorioSimulado:Habilitado = true` (en Development y, en el servidor de evaluación, con la variable `DirectorioSimulado__Habilitado` que define `3-desplegar-api.ps1`) |

## 2. Baja manual

```http
POST /api/colaboradores/mgarcia/baja
{ "motivo": "Término de contrato, aviso de RR. HH. tardío", "marca": "AAAAAAAAB9E=" }
```

| Respuesta | Cuándo |
|---|---|
| `204` | Correcta |
| `400` ERR-03 | Falta el motivo o la marca, o el motivo supera 500 caracteres |
| `403` ERR-09 | Intenta darse de baja a sí mismo |
| `404` ERR-01 | El usuario no existe |
| `409` ERR-02 | Ya estaba dado de baja |
| `409` ERR-05 | Otro administrador cambió el registro después de que el portal lo leyó (ver T-17) |

## Concurrencia entre servidores (T-17)

- **Marca:** la baja manual envía la `marca` (el `rowversion` del colaborador, en Base64) que leyó el portal. La fila se
  lee con bloqueo (`UPDLOCK`) y, si la marca no coincide, no se guarda nada y responde **409 · ERR-05**. Dos bajas al
  mismo tiempo, una en cada servidor, no se cruzan.
- **Sesiones:** las dos instancias comparten en Redis la clave `msc-rbac:sesion-revocada:{usuario}`. En cada solicitud,
  la API rechaza la cookie si se emitió antes de esa revocación. Si Redis no responde, revisa la cuenta en SQL Server.
- **Proxy:** la API confía en `X-Forwarded-For` y `X-Forwarded-Proto` solo si vienen de nginx (`Proxy:Confiables`,
  por defecto 10.80.0.10).

## Cómo probarlo en el ambiente de evaluación

Desde PowerShell, con una cuenta de Administrador TI (la contraseña la entrega el equipo):

```powershell
$base = 'https://lcs-v2.alumnos.itlopez.com'
Invoke-RestMethod "$base/api/auth/ingresar" -Method Post -ContentType 'application/json' `
  -Body (@{ usuario = 'rsalas'; contrasena = Read-Host 'Contraseña' } | ConvertTo-Json) -SessionVariable s
Invoke-RestMethod "$base/api/directorio-simulado/desvinculaciones" -Method Post -ContentType 'application/json' `
  -Body (@{ usuario = 'lrojas' } | ConvertTo-Json) -WebSession $s
```

Resultado esperado: `estado: DESACTIVADO`. Si `lrojas` tenía una sesión abierta en el portal, en su siguiente clic
vuelve a la pantalla de ingreso, y ya no puede ingresar.

Para volver a probar, reinicie los datos de prueba (los scripts de `database/` se aplican de nuevo en una base limpia).
