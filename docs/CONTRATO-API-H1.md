# Contrato de la API · Hito 1

Endpoints que el portal (`web/`) espera de la API .NET. El portal ya funciona con una API
simulada que aplica estas mismas reglas (`web/src/api/simulado.ts`). Para conectarlo a la API
real basta con poner `VITE_API_SIMULADA=false` en `web/.env.local` (o borrar esa línea: la API simulada
solo se usa cuando dice exactamente `true`).

## Reglas generales

- La sesión viaja en una **cookie** (HttpOnly, Secure, SameSite=Strict) que emite ASP.NET Core. Se cierra tras
  **15 minutos sin uso** y dura como máximo **8 horas** desde el ingreso (CP-47); después, la API responde 401 y el
  portal vuelve al ingreso con el aviso "Su sesión terminó".
- Toda respuesta de error usa este cuerpo, con el código del catálogo ERR-01 a ERR-16 del informe:

  ```json
  { "codigo": "ERR-04", "mensaje": "Texto para mostrar al usuario" }
  ```

- 401 sin sesión, 403 con rol incorrecto (SEC-02); cada 403 queda en la bitácora como `ACCESO_DENEGADO`. Los mensajes
  no revelan detalles internos (SEC-05).

## Endpoints

| Método y ruta | Rol | Cuerpo | Respuesta | Errores |
|---|---|---|---|---|
| `POST /api/auth/ingresar` | Público | `{ usuario, contrasena }` | `200 { usuario, nombre, rol }` | ERR-13 credenciales (mismo mensaje siempre, también en el 5.º intento fallido, que bloquea la cuenta 15 minutos), ERR-14 desde el 6.º intento (423, CP-43). Cada intento fallido deja `LOGIN_FALLIDO` en la bitácora |
| `POST /api/auth/salir` | Con sesión | — | `204` | — |
| `POST /api/solicitudes-acceso` | Público | `{ usuario }` | `204` | ERR-01 no está en el directorio, ERR-02 ya tiene cuenta o solicitud pendiente |
| `GET /api/solicitudes-acceso?estado=PENDIENTE` | ADMINISTRADOR_TI | — | `200 [{ id, usuario, nombre, departamento, creadaEn, estado }]` | 401, 403 |
| `POST /api/solicitudes-acceso/{id}/aprobar` | ADMINISTRADOR_TI | `{ idPerfil }` | `204` (crea cuenta PENDIENTE_ACTIVACION, asigna perfil, envía enlace, evento ACCESO_APROBADO) | ERR-04 aprobar lo que creó (403), ERR-05 cambió (409), ERR-06 perfil desactivado |
| `POST /api/solicitudes-acceso/{id}/rechazar` | ADMINISTRADOR_TI | — | `204` | ERR-04, ERR-05 |
| `POST /api/cuentas/activar` | Público (con token) | `{ token, contrasena }` | `204` (cuenta ACTIVA, solo se guarda el hash) | ERR-15 enlace usado o vencido, ERR-16 contraseña débil |
| `POST /api/cuentas/reenviar-activacion` | Público | `{ usuario }` | `202` siempre (si la cuenta está PENDIENTE_ACTIVACION invalida el enlace anterior y envía uno nuevo) | — (no revela si el usuario existe) |
| `POST /api/cuentas/recuperar` | Público | `{ usuario }` | `202` siempre (si la cuenta está ACTIVA o BLOQUEADA envía un enlace de recuperación) | — (no revela si el usuario existe) |
| `POST /api/cuentas/restablecer` | Público (con token) | `{ token, contrasena }` | `204` (guarda el hash nuevo, reinicia los intentos fallidos y desbloquea la cuenta, evento CONTRASENA_RESTABLECIDA) | ERR-15, ERR-16 |
| `GET /api/auth/sesion` | Con sesión | — | `200 { usuario, nombre, rol }` | 401 si no hay sesión |
| `GET /api/perfiles` | ADMINISTRADOR_TI | — | `200 [{ id, nombre, departamento, version, activo }]` | 401, 403 |
| `GET /api/mis-permisos` | Con sesión | — | `200 [{ sistema, perfil, origen, detalle, vence }]` | 401 |

`origen` es `PERFIL`, `EXCEPCION` o `MIGRADO`. `vence` es una fecha ISO o `null`.

## Enlaces del correo

Los correos llevan un enlace al portal con el token en el fragmento:

- Activación (HU17): `http://localhost:5173/#activar=<token>` → pantalla "Crear su contraseña".
- Recuperación (HU18): `http://localhost:5173/#restablecer=<token>` → pantalla "Crear una contraseña nueva".

El token se guarda en la base solo como hash (RI-09), vence a los 15 minutos y sirve una vez.
Un token de activación no sirve para restablecer, ni al revés (columna `tipo` A o R en `rbac.enlace_un_uso`).

## Respuesta genérica (no enumeración)

`reenviar-activacion` y `recuperar` responden **siempre** `202`, con el mismo tiempo de respuesta aproximado,
exista o no el usuario. El portal muestra: "Si el usuario corresponde a una cuenta del portal, recibirá un correo".
Así nadie puede usar esas pantallas para averiguar qué usuarios tienen cuenta (SEC-05).
