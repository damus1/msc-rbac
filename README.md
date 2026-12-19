# MSC RBAC · Portal de control de accesos

Proyecto Integrado TIHV43 · INACAP · Grupo LCS v2 (G08): Catalina (damus1) y José Morales (kashii1i).

Portal de control de accesos basado en roles (RBAC) para MSC Chile. Reemplaza la administración manual de
MSC.Security: los permisos se dan por perfil, las excepciones temporales las aprueba un segundo
administrador, las bajas del directorio quitan los accesos al instante y cada cambio queda en una bitácora
que no se puede alterar. Las aplicaciones satélite consultan los permisos de cada persona por una API con
caché en Redis.

Pantallas del Administrador TI: solicitudes de acceso, colaboradores (asignar perfiles y dar de baja), comparar y
clonar, perfiles (crear, versionar y desactivar), departamentos, excepciones, recertificación de accesos y bitácora.
Cualquier persona con cuenta ve sus propios permisos y cambia su contraseña.

| | |
|---|---|
| Portal desplegado | <https://lcs-v2.alumnos.itlopez.com> |
| Estado de la API | <https://lcs-v2.alumnos.itlopez.com/api/salud> |
| Manual de despliegue | [`docs/manuales/Manual-de-despliegue-MSC-RBAC.pdf`](docs/manuales/Manual-de-despliegue-MSC-RBAC.pdf) (fuente: [`docs/DESPLIEGUE.md`](docs/DESPLIEGUE.md)) |
| Manual de usuario | [`docs/manuales/Manual-de-usuario-MSC-RBAC.pdf`](docs/manuales/Manual-de-usuario-MSC-RBAC.pdf) |
| Contrato de la API | [`docs/CONTRATO-API-H1.md`](docs/CONTRATO-API-H1.md) y [`docs/CONTRATO-API-H2.md`](docs/CONTRATO-API-H2.md) |

## Arquitectura

```
                   https://lcs-v2.alumnos.itlopez.com
                                  │
             ┌────────────────────┴─────────────────────┐
             │ Linux 10.80.0.10                          │
             │ nginx (portal React + balanceo de la API) │
             │ Redis (caché de permisos, sesiones)       │
             │ Mailpit (correo de prueba)                │
             └──────────┬──────────────────┬─────────────┘
                        │                  │
          ┌─────────────┴──────┐   ┌───────┴────────────┐
          │ Windows 10.80.0.11 │   │ Windows 10.80.0.12 │
          │ API .NET 10 (IIS)  │   │ API .NET 10 (IIS)  │
          │ SQL Server         │   └────────────────────┘
          └────────────────────┘
```

| Capa | Tecnología | Carpeta |
|---|---|---|
| Portal | React + TypeScript (Vite) | `web/` |
| API | .NET 10 con FastEndpoints | `src/Msc.Rbac.Api` |
| Lógica y acceso a datos | Microsoft.Data.SqlClient, StackExchange.Redis, ASP.NET Identity (hash de contraseñas) | `src/Msc.Rbac.Infrastructure`, `src/Msc.Rbac.Domain` |
| Base relacional | SQL Server, esquema `rbac` sobre la base legada `SecurityNetDemo` del taller | `database/` |
| Base no relacional | Redis: documento de permisos por usuario, versión de la caché y revocación de sesiones | — |
| Despliegue | Scripts de Linux (bash) y de Windows (PowerShell) | `deploy/` |
| Pruebas | xUnit (API), Playwright (portal), k6 (carga) | `tests/`, `web/e2e`, `tests/carga` |

## Puesta en marcha

### En los servidores (ambiente de evaluación)

Seguir el **manual de despliegue**: 8 pasos numerados, desde una máquina limpia, con prerrequisitos,
variables de entorno, manejo de secretos, verificación posterior y qué hacer si algo falla.
Resumen del orden:

1. Linux: `sudo bash deploy/linux/instalar.sh` (nginx, Redis, Mailpit y `/etc/msc-rbac/secretos.env`).
2. Windows 1 y 2: `deploy\windows\1-preparar-servidor.ps1`.
3. Windows 1: `deploy\windows\2-instalar-sql.ps1` (SQL Server).
4. Windows 1 y 2: `deploy\windows\3-desplegar-api.ps1 -Instancia api1` (y `api2`). La API crea la base y
   aplica los scripts de `database/` al arrancar.
5. Clave de la aplicación de prueba: `deploy/linux/clave-aplicacion.sh` y `deploy\windows\4-clave-aplicacion.ps1`.
6. Verificar: `/api/salud` debe responder `{"sql":"OK","redis":"OK",…}`.

### En un computador local (desarrollo)

Requisitos: .NET SDK 10, Docker Desktop, Node.js (versión LTS) y Git.

```powershell
scripts\levantar-local.cmd     # SQL Server, Redis y Mailpit en Docker + la API en http://localhost:5080
scripts\levantar-web.cmd       # el portal en http://localhost:5173
```

La contraseña de SQL Server se pide la primera vez y se guarda en `.env` y en `dotnet user-secrets`, nunca
en el repositorio. Paso a paso y cómo volver a empezar desde cero: [`docs/DESARROLLO.md`](docs/DESARROLLO.md).

## Datos semilla

Se cargan solos cuando la API arranca por primera vez. Cada script de `database/` se aplica una sola vez y
queda registrado en `dbo.script_aplicado`.

| Script | Contenido |
|---|---|
| `database/legado/*` | Base `SecurityNetDemo` del taller: usuarios, aplicaciones y perfiles de MSC.Security |
| `rbac/001_esquema.sql` | Esquema `rbac` con claves foráneas, `UNIQUE` y `CHECK` |
| `rbac/002_bitacora.sql` | Bitácora `rbac.evento_auditoria` (tabla ledger de solo agregar) |
| `rbac/003_datos_semilla.sql` | Colaboradores vigentes del directorio, perfiles corporativos y permisos migrados |
| `rbac/004_cuentas_prueba.sql` | Cuentas de prueba del portal (tabla siguiente) |
| `rbac/005` a `007` | Formatos de respaldo de las excepciones, cálculo de permisos efectivos y procedimientos de fachada |
| `rbac/008_recertificacion.sql` | Campañas de recertificación de accesos (HU11) |

Cuentas de prueba por rol:

| Usuario | Rol | Uso en el plan de pruebas |
|---|---|---|
| `rsalas` | Administrador de TI | Flujo principal: solicitudes, perfiles, excepciones, bajas |
| `ctorres` | Administrador de TI | Segundo administrador: aprueba excepciones y prueba la concurrencia (CP-28) |
| `lrojas`, `mgarcia`, `jperez` | Colaborador | Mis permisos y cambio de contraseña; intentos de entrar a rutas de administrador |
| `nuevo01` | Solo en el directorio simulado | Alta desde el directorio (CP-05) |

La contraseña de las cuentas de prueba de los servidores **no está en el repositorio**. Se entrega al
docente por un canal aparte, y se cambia con `deploy/linux/clave-cuentas-prueba.sh`.

## Pruebas

```powershell
dotnet test MscRbac.slnx           # API: reglas, autorización por rol en todos los endpoints, caché
scripts\probar-web.cmd             # portal de punta a punta con Playwright
```

Cada pull request publica el informe de las pruebas de la API en el resumen del CI. Qué se ejecuta, dónde queda la
evidencia y el último resultado de cada prueba: [`docs/pruebas/INFORME-EJECUCION.md`](docs/pruebas/INFORME-EJECUCION.md).

Prueba de carga (T-25) en el servidor Linux, con k6 sobre 1000 colaboradores sintéticos y escalones de 150,
300 y 600 usuarios de 5 minutos: [`tests/carga/LEEME.md`](tests/carga/LEEME.md). Resultados del 11-12-2026
con 600 usuarios simultáneos:

| Escenario | P95 | Meta | Errores |
|---|---|---|---|
| RD-01 caché caliente | 1,5 ms | < 20 ms | 0 % |
| RD-02 sin caché | 2,0 ms | < 100 ms | 0 % |
| RD-03 Redis detenido | 1,9 ms | < 100 ms | 0 % |
| RD-04 con un cambio de permisos por segundo | 1,5 ms | < 24 ms, 0 desfases SQL/Redis | 0 % |

## Seguridad de la base de datos

La API se conecta a SQL Server con el usuario `msc_rbac_app` (RI-06, CP-38), que solo lee, escribe y ejecuta
procedimientos en `SecurityNetDemo`: no puede cambiar tablas, modificar la bitácora ni administrar el servidor. La
cuenta `sa` se usa solo durante el despliegue, para crear o actualizar la base. Prueba:
[`database/pruebas/permisos_usuario_app.sql`](database/pruebas/permisos_usuario_app.sql).

## Estructura del repositorio

```
src/        API (.NET 10) y lógica
web/        portal (React) y pruebas de Playwright
database/   scripts SQL: base legada, esquema rbac, datos semilla y pruebas de regresión
deploy/     scripts de instalación de los servidores Linux y Windows
tests/      pruebas de la API y prueba de carga (k6)
docs/       manuales, contratos de la API y guías
scripts/    atajos para Windows (levantar, probar, capturas del manual)
```
