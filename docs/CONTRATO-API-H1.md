# Contrato de la API · Hito 1

Endpoints que el portal (`web/`) espera de la API .NET. El portal ya funciona con una API
simulada que aplica estas mismas reglas (`web/src/api/simulado.ts`). Para conectarlo a la API
real basta con poner `VITE_API_SIMULADA=false` en `web/.env.local`.

## Reglas generales

- La sesión viaja en una **cookie** (HttpOnly, Secure, SameSite=Strict) que emite ASP.NET Core Identity.
- Toda respuesta de error usa este cuerpo, con el código del catálogo ERR-01 a ERR-16 del informe:

  ```json
  { "codigo": "ERR-04", "mensaje": "Texto para mostrar al usuario" }
  ```

- 401 sin sesión, 403 con rol incorrecto (SEC-02). Los mensajes no revelan detalles internos (SEC-05).

## Endpoints

| Método y ruta | Rol | Cuerpo | Respuesta | Errores |
|---|---|---|---|---|
| `POST /api/auth/ingresar` | Público | `{ usuario, contrasena }` | `200 { usuario, nombre, rol }` | ERR-13 credenciales (mismo mensaje siempre), ERR-14 bloqueada tras 5 intentos (423) |
| `POST /api/auth/salir` | Con sesión | — | `204` | — |
| `POST /api/solicitudes-acceso` | Público | `{ usuario }` | `204` | ERR-01 no está en el directorio, ERR-02 ya tiene cuenta o solicitud pendiente |
| `GET /api/solicitudes-acceso?estado=PENDIENTE` | ADMINISTRADOR_TI | — | `200 [{ id, usuario, nombre, departamento, creadaEn, estado }]` | 401, 403 |
| `POST /api/solicitudes-acceso/{id}/aprobar` | ADMINISTRADOR_TI | `{ idPerfil }` | `204` (crea cuenta PENDIENTE_ACTIVACION, asigna perfil, envía enlace, evento ACCESO_APROBADO) | ERR-04 aprobar lo que creó (403), ERR-05 cambió (409), ERR-06 perfil desactivado |
| `POST /api/solicitudes-acceso/{id}/rechazar` | ADMINISTRADOR_TI | — | `204` | ERR-04, ERR-05 |
| `POST /api/cuentas/activar` | Público (con token) | `{ token, contrasena }` | `204` (cuenta ACTIVA, solo se guarda el hash) | ERR-15 enlace usado o vencido, ERR-16 contraseña débil |
| `GET /api/perfiles` | ADMINISTRADOR_TI | — | `200 [{ id, nombre, departamento, version, activo }]` | 401, 403 |
| `GET /api/mis-permisos` | Con sesión | — | `200 [{ sistema, perfil, origen, detalle, vence }]` | 401 |

`origen` es `PERFIL`, `EXCEPCION` o `MIGRADO`. `vence` es una fecha ISO o `null`.

## Enlace del correo

El correo de activación lleva un enlace al portal con el token en el fragmento:
`http://localhost:5173/#activar=<token>`. El portal lo lee y abre la pantalla "Crear su contraseña".
El token se guarda en la base solo como hash (RI-09), vence a los 15 minutos y sirve una vez.
