# Pruebas del Hito 1 · Acceso y cuentas (T-14)

Casos del plan de pruebas del informe de la EVA 2 (sección 10) que corresponden al Hito 1:
HU12, HU13, HU15, HU16, HU17 y HU18 (RF-12, RF-13, RF-15, RF-16 y RF-17).

Criterio de aprobación del informe: todos los casos de las historias Must Have aprobados y ningún
caso de seguridad fallido. Un caso fallido se registra como incidencia en el tablero con su ID.

## Cómo se ejecutan

| Tipo | Cómo | Dónde |
|---|---|---|
| **Automáticas (portal)** | `.\scripts\probar-web.cmd` | `web/e2e/hito1.spec.ts` · Playwright con Microsoft Edge a 1366 × 768 |
| **Automáticas contra la API real** | `.\scripts\probar-web.cmd https://lcs-v2.alumnos.itlopez.com` (servidores) o, en local, `.\scripts\probar-web.cmd http://localhost:5173` con `VITE_API_SIMULADA=false` | Mismas pruebas. Las que necesitan algo que todavía no está en main se saltan y el informe dice qué falta |
| **Manuales** | Seguir los pasos de este documento y anotar el resultado | Portal, SQL Server Management Studio o Azure Data Studio, Mailpit (http://localhost:8025) |

Datos de prueba: `rsalas` y `ctorres` (Administrador TI), `lrojas`, `mgarcia`, `jperez` (Colaborador),
`nuevo01` (solo en AD, sin cuenta), `noexiste` (en ninguna parte). En modo simulado la contraseña de
prueba es la de desarrollo (`web/src/api/simulado.ts`); en los servidores es otra, que está solo en
`/etc/msc-rbac/secretos.env` (`CLAVE_CUENTAS_PRUEBA`) y las pruebas automáticas la piden como `PRUEBAS_CLAVE`. En modo simulado, además, `nuevo01` reemplaza a `lrojas` como persona sin cuenta.

**Estado:** ✅ aprobado · 🟡 aprobado en modo simulado, falta repetirlo con la API real · ⏳ pendiente (necesita la API o el proceso de AD) · ❌ fallido

## Casos

| ID | Historia | Qué se prueba | Automática | Estado | Verificación extra con la API real |
|---|---|---|---|---|---|
| CP-01 | HU15 | Pedir acceso queda PENDIENTE y lo ven los administradores | Sí | ✅ | Fila en `rbac.solicitud_acceso` con estado PENDIENTE |
| CP-02 | HU16 | rsalas aprueba con "Operador de muelle": cuenta PENDIENTE_ACTIVACION, perfil asignado, correo con enlace | Sí | ✅ | Correo en Mailpit; evento `ACCESO_APROBADO` en `rbac.evento_auditoria` |
| CP-03 | HU17 | El enlace crea la contraseña y la cuenta queda ACTIVA | Sí | ✅ | En `rbac.cuenta` solo hay un hash (no la contraseña) |
| CP-04 | HU13 | lrojas llega a "Mis permisos" y rsalas a la administración | Sí | ✅ | — |
| CP-05 | HU12 | nuevo01 aparece en AD → se crea el colaborador sin cuenta ni permisos | No | ⏳ | Fila en `rbac.colaborador` y en `rbac.ejecucion_sincronizacion` |
| CP-06 | HU12 | Quitar a lrojas de AD → DESACTIVADA y 0 permisos en ≤ 10 min | No | ⏳ | Con la integración por eventos (D-12) debe ser inmediato; evento `BAJA_AUTOMATICA` |
| CP-15 | HU14 | "Mis permisos" lista los permisos con su origen y sin botones para modificar | Sí | 🟡 | — |
| CP-19 | HU18 | "Olvidé mi contraseña": la nueva funciona y la anterior no | Sí | ✅ | Correo de recuperación en Mailpit |
| CP-26 | HU15 | `noexiste` no puede pedir acceso (ERR-01) | Sí | ✅ | No se crea fila en `rbac.solicitud_acceso` |
| CP-31 | HU12 | AD devuelve solo 40 de 100 activos → el freno evita bajas masivas | No | ⏳ | Ejecución registrada como frenada; aviso a TI |
| CP-33 | HU17 | Contraseñas débiles → ERR-16 (con el usuario, corta, solo números) | Sí | ✅ | — |
| CP-34 | HU16 | Quien creó la solicitud no puede aprobarla (403, ERR-04), ni por pantalla ni por API | No | ⏳ | Llamada directa a `POST /api/solicitudes-acceso/{id}/aprobar`; evento `ACCESO_DENEGADO` |
| CP-43 | HU13 | 5 intentos fallidos con el mismo mensaje → ERR-14 | Sí | ❌ | La API se adelanta: ERR-14 en el 5.º intento (11-12, pendiente de ajuste). 5 eventos `LOGIN_FALLIDO`; desbloqueo a los 15 minutos |
| CP-44 | HU17 | Enlace usado o reemplazado → ERR-15; el nuevo sirve una sola vez | Sí | ✅ | Enlace vencido: cambiar `expira_en` en `rbac.enlace_un_uso` y abrirlo |
| CP-45 | HU17 | Cambiar la contraseña cierra la sesión abierta en otro navegador | No | ⏳ | Dos navegadores con la misma cuenta |
| CP-46 | HU13 | La contraseña no aparece en la base, la bitácora, los registros ni los correos | No | ⏳ | Buscar `C0ntraseña-Prueba!` en todo |
| CP-47 | HU13 | La sesión termina a los 15 min sin uso y a las 8 h en total | No | ⏳ | Configurar tiempos cortos solo para la prueba |
| CP-48 | — | Un PR con una contraseña en el código hace fallar el pipeline | No | ⏳ | Rama de prueba con una cadena de conexión con `Password=`; gitleaks debe fallar |
| CP-49 | HU18 | Recuperar responde igual para `lrojas` y `noexiste`; solo lrojas recibe correo | Sí | ✅ | Revisar Mailpit: un solo correo |
| CP-51 | HU16 | Con el servidor de correo detenido, la aprobación se confirma y el enlace llega al reintentar | No | ⏳ | `docker compose stop correo`, aprobar, `docker compose start correo` |

Pruebas adicionales automáticas (casos de borde del informe):

| ID | Qué se prueba | Estado |
|---|---|---|
| CP-26b | No se puede pedir acceso dos veces (ERR-02) | ✅ |
| CP-43b (CB-05) | Recuperar la contraseña desbloquea una cuenta bloqueada | ✅ |

## Registro de ejecuciones

| Fecha | Quién | Modo | Resultado | Observaciones |
|---|---|---|---|---|
| 08-12-2026 | Catalina (con Claude) | Simulado, Chromium 1366 × 768 | 11 de 11 aprobadas | Primera ejecución. Pendiente repetir en Edge y contra la API real. |
| 09-12-2026 | Catalina (con Claude) | **API real** en los servidores (`a562079`), Edge 1366 × 768 | 2 aprobadas, 1 fallida, 8 saltadas (+8 del Hito 2) | CP-04 y CP-26 ✅. CP-43 ❌: el portal mostraba "Su sesión terminó" ante una contraseña equivocada (cualquier 401); corregido en `web/src/api/cliente.ts`, se repite al desplegar. Saltadas por falta de: alta de nuevo01 desde el directorio (T-13), correos con enlace (T-12) y `GET /api/mis-permisos`. |
| 11-12-2026 | Catalina (con Claude) | **API real** en los servidores (`11b8242`), Edge 1366 × 768, correos en Mailpit | **9 aprobadas, 1 fallida, 1 saltada** (+8 del Hito 2) | ✅ CP-01 a CP-04 (persona nueva creada con el aviso simulado de AD → solicitud → rsalas aprueba → correo en Mailpit → crea su contraseña → ingresa), CP-04, CP-19, CP-26, CP-26b, CP-33, CP-43b, CP-44 y CP-49. ❌ **CP-43**: la API responde ERR-14 ya en el 5.º intento fallido; el plan y el contrato piden el mismo mensaje (ERR-13) en los 5 y ERR-14 desde el 6.º (`ServicioIngreso`, pendiente de José). Saltada: CP-15, falta `GET /api/mis-permisos` (T-21). Defecto del portal corregido: "Cerrar sesión" no volvía al ingreso si la sesión ya estaba cerrada en el servidor. |

## Cierre del hito (según T-14)

"Pedir acceso → otro aprueba → crear la contraseña → entrar; un enlace vencido no sirve; si AD deja de
traer a alguien, se desactiva solo." Los dos primeros puntos están cubiertos por CP-01 a CP-04 y CP-44.
El tercero (CP-06) depende de la sincronización con AD (T-13) y de la integración por eventos.

**Bloqueo encontrado con la API real (09-12-2026), resuelto el 10-12:** `POST /api/solicitudes-acceso` exigía que la
persona ya estuviera en `rbac.colaborador` y `nuevo01` solo estaba en el directorio. Con el alta desde el directorio
(T-13, #35) quedó resuelto. Contra los servidores, cada corrida crea su propia persona nueva con
`POST /api/directorio-simulado/ingresos`, para que las pruebas se puedan repetir.
