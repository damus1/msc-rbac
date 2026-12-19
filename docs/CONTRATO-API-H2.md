# Contrato de la API · Hito 2 y EVA 4 (perfiles, colaboradores, excepciones, bitácora, departamentos y recertificación)

Lo que necesitan las pantallas del Hito 2 del portal (`web/src/paginas/`). Mismas convenciones que
`docs/CONTRATO-API-H1.md`: JSON, sesión por cookie, y errores con el cuerpo `{ "codigo": "ERR-xx", "mensaje": "..." }`
del catálogo del informe (sección 6). Todas las rutas son solo para **ADMINISTRADOR_TI** (si no: 403, ERR-09), salvo
las marcadas como "Con sesión".

La API simulada (`web/src/api/simulado.ts`) implementa estas mismas reglas; sirve de referencia ejecutable. Las
pruebas de punta a punta de estas pantallas (`web/e2e/hito2.spec.ts`, `bitacora.spec.ts`, `catalogo.spec.ts` y
`recertificacion.spec.ts`) cambian datos conocidos, por eso se ejecutan con la API simulada; contra los servidores
se prueban a mano siguiendo el manual de usuario.

## Concurrencia entre servidores (T-17, CP-50)

Cada colaborador y cada perfil se devuelven con una **`marca`** (texto opaco; por ejemplo el `rowversion` de la fila,
en Base64). Toda operación que modifica envía la `marca` que leyó. Si no coincide con la actual, otro administrador
(posiblemente en el otro servidor IIS) cambió el registro: la API **no guarda nada** y responde
**409 · ERR-05** "Otro administrador modificó este registro. Recargue antes de continuar." El portal ofrece recargar.

## Catálogo y perfiles (T-15)

| Método y ruta | Cuerpo | Respuesta | Errores |
|---|---|---|---|
| `GET /api/catalogo-permisos` | — | `200 [{ idSistema, sistema, idPerfilLegado, perfilLegado }]` (de `dbo.tb_sistema` + `dbo.tb_perfil`) | — |
| `GET /api/perfiles` | — | `200 [{ id, nombre, departamento, version, activo }]` (ya en H1) | — |
| `GET /api/perfiles/{id}` | — | `200 PerfilDetalle` | 404 ERR-06 |
| `POST /api/perfiles/{id}/versiones` | `CambioDePerfil` | `200 PerfilDetalle` con la versión nueva; evento `PERFIL_VERSIONADO` | ERR-03, ERR-05 (409), ERR-06 |
| `POST /api/perfiles` | `{ nombre, idDepartamento, permisos: [{ idSistema, idPerfilLegado }], motivo }` | `201 PerfilDetalle` en la versión 1; evento `PERFIL_CREADO` (HU07) | ERR-03 (faltan datos o permiso fuera del catálogo), ERR-06 (departamento desactivado, o nombre repetido en el departamento: 409) |
| `POST /api/perfiles/{id}/estado` | `{ activo, motivo, marca }` | `200 PerfilDetalle`; eventos `PERFIL_DESACTIVADO` / `PERFIL_ACTIVADO` (HU07) | ERR-03 (desactivar sin motivo), ERR-05 (409), ERR-06 (no existe: 404; **tiene colaboradores asignados: 409, CP-27**; departamento desactivado al activar) |

```jsonc
// PerfilDetalle
{
  "id": 3, "nombre": "Operador de muelle", "departamento": "Operaciones", "version": 2, "activo": true,
  "permisos": [{ "idSistema": 20, "sistema": "Operaciones Demo", "idPerfilLegado": 3, "perfilLegado": "OPERADOR" }],
  "asignados": [{ "usuario": "lrojas", "nombre": "Luis Rojas", "version": 1 }],
  "marca": "AAAAAAAAB9E="
}
// CambioDePerfil
{
  "permisos": [{ "idSistema": 20, "idPerfilLegado": 3 }, { "idSistema": 30, "idPerfilLegado": 4 }],
  "aplicarA": "ALGUNOS",            // "TODOS" o "ALGUNOS"
  "usuarios": ["lrojas"],           // obligatorio si aplicarA = "ALGUNOS"
  "motivo": "El jefe de turno también factura",
  "marca": "AAAAAAAAB9E="
}
```

Reglas (HU03): se crea `perfil_version` n+1 con sus permisos. Con `TODOS`, todas las asignaciones vigentes del perfil
pasan a la versión nueva; con `ALGUNOS`, solo las de esos usuarios y **las demás siguen en su versión**. Se recalcula
`rbac.permiso_efectivo` de los afectados y se encola el cambio en `rbac.cambio_pendiente` (Redis). Falta de permisos,
motivo o usuarios → ERR-03.

Un perfil **nunca se borra** (RI-08): se desactiva, y solo si nadie lo tiene asignado. Desactivado no se puede asignar ni
versionar; `GET /api/perfiles` lo sigue listando con `activo: false` y las pantallas que asignan muestran solo los
vigentes (CP-23).

## Departamentos (HU06, RF-07)

| Método y ruta | Cuerpo | Respuesta | Errores |
|---|---|---|---|
| `GET /api/departamentos` | — | `200 [{ id, nombre, activo, perfilesVigentes }]` | — |
| `POST /api/departamentos` | `{ nombre }` | `201 Departamento`; evento `DEPARTAMENTO_CREADO` | ERR-03 (vacío o más de 100 caracteres), ERR-06 (nombre repetido, 409) |
| `POST /api/departamentos/{id}/nombre` | `{ nombre }` | `204`; evento `DEPARTAMENTO_RENOMBRADO` | ERR-03, ERR-06 (no existe: 404; repetido: 409) |
| `POST /api/departamentos/{id}/estado` | `{ activo, motivo }` | `204`; eventos `DEPARTAMENTO_DESACTIVADO` / `DEPARTAMENTO_ACTIVADO` | ERR-03 (desactivar sin motivo), ERR-06 (no existe: 404; **tiene perfiles vigentes: 409**) |

Un departamento nunca se borra (RI-08).

## Colaboradores (T-16)

| Método y ruta | Cuerpo | Respuesta | Errores |
|---|---|---|---|
| `GET /api/colaboradores?buscar=texto` | — | `200 [{ usuario, nombre, departamento, estado, tieneCuenta, perfiles: ["Operador de muelle v1"] }]` | — |
| `GET /api/colaboradores/{usuario}` | — | `200 Colaborador` | 404 ERR-01 |
| `POST /api/colaboradores/{usuario}/perfiles` | `{ idPerfil, marca }` | `204`; evento `PERFIL_ASIGNADO` | ERR-02, ERR-05, ERR-06 (inactivo o ya asignado) |
| `DELETE /api/colaboradores/{usuario}/perfiles/{idPerfil}?marca=...` | — | `204`; evento `PERFIL_QUITADO` | ERR-02, ERR-05 |
| `POST /api/colaboradores/{usuario}/baja` | `{ motivo, marca }` | `204`; estado DESACTIVADO, 0 permisos efectivos, borra su copia en Redis **al instante**; evento `BAJA_MANUAL` | ERR-02, ERR-03, ERR-05, ERR-09 (darse de baja a sí mismo) |

```jsonc
// Colaborador
{
  "usuario": "mgarcia", "nombre": "María García", "departamento": "Finanzas",
  "estado": "ACTIVO",                // o "DESACTIVADO"
  "tieneCuenta": true,
  "perfiles": [{ "idPerfil": 4, "nombre": "Facturador", "version": 1 }],
  "permisos": [ /* PermisoEfectivo, igual que GET /api/mis-permisos */ ],
  "excepciones": [ /* Excepcion */ ],
  "marca": "AAAAAAAAB9I="
}
```

### Bajas: las dos API que pidió el profesor (entrevista EVA 3, preguntas 4 y 5)

1. **Desvinculación desde el directorio (simulada).** Lo normal es que RR. HH. avise a TI antes de la salida y TI
   desactive a la persona en AD; AD avisa al sistema y este quita los accesos (D-12, T-13). Como no hay AD real, una
   API simula ese aviso.
2. **Baja manual.** Si el aviso de RR. HH. no llegó a tiempo, TI da de baja desde el portal con la ruta de arriba
   (`POST /api/colaboradores/{usuario}/baja`).

En ambos casos el acceso se pierde de inmediato, sin esperar los 10 minutos.

| Método y ruta | Quién la llama | Cuerpo | Respuesta | Errores |
|---|---|---|---|---|
| `POST /api/directorio-simulado/desvinculaciones` | Solo ambiente de prueba; ADMINISTRADOR_TI | `{ usuario, fecha? }` | `202`; saca a la persona de `tb_usuario_ad_staging` (ya no está en el directorio), la deja DESACTIVADA, quita sus permisos y cierra sus sesiones; evento `BAJA_POR_DIRECTORIO` | ERR-01 (no existe), ERR-02 (ya desactivado) |

## Comparar y clonar (T-18)

| Método y ruta | Cuerpo | Respuesta | Errores |
|---|---|---|---|
| `GET /api/colaboradores/comparar?a=usuario&b=usuario` | — | `200 { a: Colaborador, b: Colaborador }` | ERR-07 (misma persona), 404 ERR-01 |
| `POST /api/colaboradores/{destino}/clonar` | `{ origen, motivo, ticket, perfiles? }` | `204`; evento `PERFILES_CLONADOS` con los perfiles elegidos | ERR-02, ERR-03 (también si `perfiles` viene vacío), ERR-07 |

Se copian los **perfiles elegidos** del origen (`perfiles`: ids; si no viene, todos), en la versión que tiene el origen,
que el destino no tenga (HU08). **Nunca se copian las excepciones.**

## Excepciones (T-19)

| Método y ruta | Cuerpo | Respuesta | Errores |
|---|---|---|---|
| `GET /api/excepciones?estado=PENDIENTE\|APROBADA\|TODAS` | — | `200 [Excepcion]` (las aprobadas con `termina` pasada salen como VENCIDA) | — |
| `POST /api/excepciones` | **multipart/form-data** (ver abajo) | `204`; queda PENDIENTE; evento `EXCEPCION_SOLICITADA` | ERR-02, ERR-03, ERR-06, ERR-10, ERR-11 |
| `POST /api/excepciones/{id}/aprobar` | — | `204`; recalcula permisos y encola el cambio a Redis; evento `EXCEPCION_APROBADA` | ERR-04 (403, la pidió el mismo admin), ERR-05 (409, ya no está pendiente) |
| `POST /api/excepciones/{id}/rechazar` | `{ motivo }` | `204`; evento `EXCEPCION_RECHAZADA` | ERR-03, ERR-04, ERR-05 |

Campos del formulario de `POST /api/excepciones`: `usuario`, `tipo` (`CONCESION` o `RETIRO`), `idSistema`,
`idPerfilLegado`, `termina` (`AAAA-MM-DD`), `motivo`, `ticket` y `adjuntos` (0 a 5 archivos, el mismo nombre de campo
repetido).

```jsonc
// Excepcion
{
  "id": 1, "usuario": "lrojas", "nombreColaborador": "Luis Rojas",
  "tipo": "CONCESION", "sistema": "Facturacion Demo", "perfilLegado": "FACTURADOR",
  "termina": "2027-01-08", "motivo": "Reemplazo por vacaciones", "ticket": "TI-2001",
  "solicitadaPor": "rsalas", "estado": "PENDIENTE",
  "adjuntos": [{ "nombre": "aprobacion-jefatura.msg", "tipo": "msg", "bytes": 48213 }]
}
```

Reglas acordadas con el profesor en la entrevista:

- **Plazo:** el portal ofrece plazos estándar (7, 30, 90 y 180 días) y una fecha personalizada con calendario. La API
  valida que `termina` sea posterior a hoy y **como máximo 180 días** (ERR-11, como dice el informe y la restricción
  `ck_exc_fechas`).
- **Adjuntos:** se aceptan formatos mezclados: correo de Outlook (`.msg`), PDF, Word (`.doc`, `.docx`) e imagen
  (`.jpg`, `.jpeg`, `.png`). Hasta 5 archivos de 5 MB cada uno; si no, ERR-10. La restricción de tipo de
  `rbac.adjunto_auditoria` ya acepta esos formatos y varios adjuntos por excepción (`database/rbac/005_adjuntos_entrevista.sql`).
- **Separación de funciones:** la aprueba o rechaza un administrador distinto del que la pidió (ERR-04, 403, el intento
  queda en la bitácora).

## Mis permisos y contraseña (T-21) · Con sesión

| Método y ruta | Cuerpo | Respuesta | Errores |
|---|---|---|---|
| `GET /api/mis-permisos` | — | `200 [PermisoEfectivo]` con `origen` (PERFIL, EXCEPCION, MIGRADO), `detalle` y `vence` (ya en H1) | 401 |
| `POST /api/cuentas/cambiar-contrasena` | `{ actual, nueva }` | `204`; cierra las demás sesiones de la cuenta (CP-45); evento `CONTRASENA_CAMBIADA` | ERR-03, ERR-13 (actual incorrecta), ERR-16 |

## Consulta de permisos para las aplicaciones (T-22) · la usa la prueba de carga

Es la consulta que hacen las 37 aplicaciones (satélites). No usa la sesión del portal: la aplicación se identifica con
su código y su clave (el hash SHA-256 de la clave está en `rbac.aplicacion.clave_hash`, CP-42).

| Método y ruta | Encabezados | Respuesta | Errores |
|---|---|---|---|
| `GET /api/aplicaciones/permisos/{usuario}?sistema=10` | `X-Aplicacion: 10`, `X-Clave-Aplicacion: <clave>` | `200` con el documento; encabezado `X-Cache`: `HIT`, `MISS`, `SIN-CACHE` (RD-02) o `DEGRADADO` (RD-03) | 401 ERR-09 si la aplicación no existe, está inactiva o la clave no es válida (mismo mensaje); 400 ERR-03 si `sistema` no es número |

```jsonc
{
  "usuario": "sint0042",
  "version": 17,                   // permisos:version:{usuario} en Redis (CP-41)
  "permisos": [
    { "dcSistema": 20, "sistema": "Operaciones Demo", "dcPerfil": 3, "perfil": "OPERADOR", "origen": "PERFIL" }
  ]
}
```

- `?sistema=` es opcional: filtra el documento a una aplicación (informe, sección 8.4).
- Colaborador desactivado o inexistente: `200` con `permisos: []` (CP-06), para no revelar quién existe.
- Caché: lee `msc-rbac:permisos:{usuario}` en Redis (TTL 10 minutos); si no está, lee `rbac.permiso_efectivo`, guarda
  el documento y responde `X-Cache: MISS`. Si Redis no responde en 50 ms, responde desde SQL y emite una alerta (RD-03).
- Con la variable `Permisos__UsarCache=false` la API no usa Redis (escenario RD-02 de la prueba de carga).

Implementación (T-22):

- Claves en Redis: `msc-rbac:permisos:{usuario}` (documento, TTL 10 min) y `msc-rbac:permisos-version:{usuario}` (sube con
  cada cambio). La versión se lee **antes** de ir a SQL Server y el documento se guarda con un script atómico de Redis
  **solo si la versión no cambió**: una consulta lenta no puede volver a guardar un permiso que se acaba de quitar (CP-36).
- Invalidación (outbox SQL → Redis, D-12): toda operación que cambia permisos escribe `rbac.cambio_pendiente` en su
  misma transacción. La API aplica esas filas en Redis (sube la versión y borra el documento) **antes de responder**
  cualquier `POST`, `PUT` o `DELETE` correcto, y un proceso de fondo las reintenta cada 2 s si Redis estaba caído.
  Por eso, cuando el portal recibe la confirmación de un cambio, las aplicaciones ya no reciben los permisos anteriores (CP-41, RD-04).
- Si Redis no responde en 50 ms, se responde desde SQL Server, se registra una alerta (`ALERTA (RD-03)` en el Visor de
  eventos, una cada 30 s como máximo) y durante 5 s no se vuelve a intentar Redis.
- El hash de la clave de cada aplicación se recuerda 1 minuto en memoria (desactivar una aplicación tarda a lo más eso).
- Configuración (`Permisos__*`): `UsarCache` (true), `EsperaMaximaRedisMs` (50), `TtlMinutos` (10),
  `SegundosSinRedisTrasFalla` (5), `SegundosEntreRevisiones` (2).
- Clave de una aplicación: `deploy/linux/clave-aplicacion.sh` la genera en el Linux y entrega la línea para
  `deploy/windows/4-clave-aplicacion.ps1`, que guarda solo el hash (ver docs/DESPLIEGUE.md, sección 4.5).

## Bitácora (HU04, RF-06) · solo lectura

| Método y ruta | Respuesta | Errores |
|---|---|---|
| `GET /api/bitacora?usuario=&tipo=&desde=AAAA-MM-DD&hasta=AAAA-MM-DD&ticket=&pagina=1&tamano=25` | `200 { total, pagina, tamano, eventos: [EventoBitacora] }`, del más nuevo al más antiguo; `tamano` máximo 100 | ERR-03 (fecha mal escrita, o `hasta` anterior a `desde`) |
| `GET /api/bitacora/adjuntos/{id}` | `200` con el archivo | 404 |

```jsonc
// EventoBitacora
{
  "id": 1042, "idOperacion": "5d0c…", "fechaUtc": "2026-12-19T17:53:12Z", "tipo": "BAJA_MANUAL",
  "operador": "rsalas", "usuario": "jperez", "nombreColaborador": "Juan Pérez",
  "ticket": null, "justificacion": "Desvinculación informada por RR. HH.",
  "detalle": { "origen": "MANUAL", "perfilesCerrados": 2, "excepcionesRevocadas": 0, "permisosQuitados": 2 },
  "anulaA": null, "adjuntos": []
}
```

`rbac.evento_auditoria` es una tabla ledger: la base rechaza cualquier cambio o borrado. Eventos de seguridad:
`LOGIN_FALLIDO` (cada intento fallido; nunca la contraseña), `ACCESO_DENEGADO` (cada 403 por rol, y el intento de
resolver una solicitud de acceso propia) e `INTENTO_AUTOAPROBACION` (excepción propia).

## Recertificación de accesos (HU11, RF-10)

| Método y ruta | Cuerpo | Respuesta | Errores |
|---|---|---|---|
| `GET /api/recertificaciones` | — | `200 [CampanaResumen]`, abiertas primero | — |
| `GET /api/recertificaciones/{id}` | — | `200 { campana: CampanaResumen, items: [ItemRecertificacion] }` | ERR-06 (404) |
| `POST /api/recertificaciones` | `{ idDepartamento }` | `201` con el detalle; evento `RECERTIFICACION_ABIERTA` | ERR-03, ERR-06 (departamento desactivado; ya tiene una campaña abierta: 409; sin accesos que revisar) |
| `POST /api/recertificaciones/{id}/accesos/{idItem}` | `{ decision: "CONFIRMA" \| "REVOCA", motivo }` | `204`; eventos `ACCESO_CONFIRMADO` / `ACCESO_REVOCADO` | ERR-03 (revocar sin motivo), ERR-05 (campaña cerrada, o el acceso ya fue revisado: 409), ERR-06 (404) |
| `POST /api/recertificaciones/{id}/cerrar` | — | `204`; evento `RECERTIFICACION_CERRADA` | ERR-03 (quedan accesos sin revisar), ERR-05 (ya cerrada) |

```jsonc
// CampanaResumen
{ "id": 1, "idDepartamento": 3, "departamento": "Finanzas", "estado": "ABIERTA",
  "abiertaEn": "2026-12-19T18:01:00Z", "abiertaPor": "rsalas", "cerradaEn": null, "cerradaPor": null,
  "total": 2, "confirmados": 1, "revocados": 0 }
// ItemRecertificacion
{ "id": 7, "usuario": "mgarcia", "nombre": "María García", "origen": "PERFIL", "descripcion": "Perfil Facturador v1",
  "decision": null, "motivo": null, "decididaPor": null, "decididaEn": null }
```

Reglas:

- **Abrir:** se fotografían los accesos vigentes de las personas activas del departamento (`departamento_ad` del
  directorio): perfiles asignados, concesiones aprobadas y permisos migrados del legado (`rbac.item_recertificacion`,
  `database/rbac/008_recertificacion.sql`). Una sola campaña abierta por departamento.
- **Revocar** rige al instante: cierra la asignación del perfil, revoca la concesión o quita el permiso migrado, recalcula
  los permisos efectivos (`rbac.recalcular_permisos`) y encola el cambio en `rbac.cambio_pendiente`. La decisión es definitiva.
- **Cerrar** solo con todo revisado. Cerrada, la campaña es de solo lectura y queda como evidencia.
- La hace el **Administrador TI**: el sistema no tiene el rol "Jefatura de TI" del informe de la EVA 2.
