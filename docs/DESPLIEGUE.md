# Manual de despliegue · Portal de Accesos MSC (MSC-01, grupo LCS v2)

Este manual instala el sistema **desde cero** en los servidores que habilitó el profesor para el grupo LCS v2,
y explica cómo repetirlo en servidores propios con la misma configuración (sección 7).

## 1. Arquitectura

La solución reproduce el ambiente de MSC: la API corre en **IIS sobre Windows Server**, en dos servidores
(granja IIS), detrás de una puerta de entrada que reparte la carga.

```
Internet ── https://lcs-v2.alumnos.itlopez.com ──► Linux 10.80.0.10 (nginx, puerto 80)
                                                     ├─ /          portal React
                                                     ├─ /correo/   buzón de prueba (Mailpit)
                                                     └─ /api/*  ─┬─► Windows 1 · 10.80.0.11 · IIS · API (api1)
                                                                 └─► Windows 2 · 10.80.0.12 · IIS · API (api2)

  Windows 1 · 10.80.0.11 ─ SQL Server Express 2025 (puerto 1433, solo para las dos Windows)
  Linux     · 10.80.0.10 ─ Redis 7 (puerto 6379, con contraseña) y SMTP de prueba (puerto 1025)
```

| Servidor | Sistema | Qué corre | Recursos |
|---|---|---|---|
| Linux 10.80.0.10 | Debian 12 | nginx, Redis, Mailpit, portal compilado | 2 vCPU, 2 GB, 8 GB de disco |
| Windows 1 10.80.0.11 | Windows Server 2025 | IIS con la API (api1) y SQL Server Express 2025 | 2 vCPU, 8 GB, 15 GB libres |
| Windows 2 10.80.0.12 | Windows Server 2025 | IIS con la API (api2) | 2 vCPU, 8 GB, 15 GB libres |

Decisiones:

- **Dos instancias de la API** en IIS, como pide el plan de pruebas (sección 10.1). nginx reparte las solicitudes;
  si una Windows no responde, reintenta en la otra (CP-28, CP-50). Cada respuesta de `/api` trae el encabezado
  `X-Instancia` con la IP de la Windows que respondió.
- **Solo api1 aplica los scripts de la base** al arrancar, para que dos servidores no los ejecuten a la vez.
- **SQL Server Express** cabe en el disco disponible y soporta las tablas ledger de la bitácora (RI-06).
  SQL Server solo acepta conexiones desde las dos Windows; Redis exige contraseña.
- **HTTPS** lo termina el proxy del sitio publicado; nginx informa a la API que la conexión original fue HTTPS.

## 2. Secretos

Ninguna contraseña está en el repositorio (SEC-04, CP-48). Hay **dos opciones**, y se elige antes de empezar la instalación:

- **Opción A, las genera el script (recomendada):** no hacer nada. El script del Linux crea las contraseñas una
  sola vez en `/etc/msc-rbac/secretos.env` (solo `root`): `SQL_SA_PASSWORD`, `REDIS_PASSWORD` y `CORREO_UI_AUTH`
  (usuario y clave del buzón, forma `usuario:clave`).
- **Opción B, contraseñas propias** (por ejemplo, las que el grupo entrega en un documento aparte, fuera del
  repositorio): la plantilla está en el repositorio, así que se hace dentro del paso 4.1, después de clonar y antes
  de ejecutar `instalar.sh`. El script no reemplaza el archivo si ya existe.

  ```bash
  apt-get update && apt-get install -y git
  git clone https://github.com/kashii1i/msc-rbac.git /opt/msc-rbac
  install -d -m 700 /etc/msc-rbac
  install -m 600 /opt/msc-rbac/deploy/linux/secretos.ejemplo /etc/msc-rbac/secretos.env
  nano /etc/msc-rbac/secretos.env
  bash /opt/msc-rbac/deploy/linux/instalar.sh
  ```

  La clave de SQL Server debe tener al menos 8 caracteres con mayúsculas, minúsculas, números y un símbolo.

En los dos casos:
- **Las contraseñas no viajan por la red.** Son las de `sa`, del usuario de la API (`SQL_APP_PASSWORD`) y de Redis. La primera vez que un script de Windows las necesita (paso 4.3 en la
  Windows 1, paso 4.4 en la Windows 2) pide pegar una línea. Esa línea se obtiene en el Linux, como `root`:

  ```bash
  bash /opt/msc-rbac/deploy/linux/configuracion-windows.sh
  ```

  Se copia desde la sesión del Linux y se pega en la de la Windows (en Guacamole, con el portapapeles del menú
  `Ctrl+Alt+Shift`). Queda guardada en `C:\msc-rbac\secretos.txt`, que solo leen los administradores, y no se vuelve
  a pedir. La línea está en Base64, que **no cifra**: no se envía por correo ni chat.
- En IIS, las cadenas de conexión son variables de entorno del grupo de aplicaciones (`applicationHost.config`,
  solo administradores), no se escriben en `web.config`.

Para verlas: en el Linux, `cat /etc/msc-rbac/secretos.env`.

## 3. Cómo se entra a los servidores

Por el navegador, en **Guacamole** (`https://aula.alumnos.itlopez.com`), con el usuario del grupo. Hay tres
conexiones: Linux (SSH, entra como `root`) y las dos Windows (escritorio remoto, entran como `Administrador`).
En las Windows, abrir **PowerShell como administrador** con `Win + R`, escribir `powershell` y Enter.

## 4. Instalación desde cero

Hacerlo en este orden. Cada script se puede repetir sin problema.

### 4.1 Linux (10.80.0.10)

```bash
apt-get update && apt-get install -y git
git clone https://github.com/kashii1i/msc-rbac.git /opt/msc-rbac
bash /opt/msc-rbac/deploy/linux/instalar.sh
```

Instala nginx, Redis, Mailpit y Node.js 22, genera los secretos, compila el portal y configura nginx.
Al final indica si las dos API ya responden (la primera vez todavía no).

### 4.2 Las dos Windows: preparar el servidor

En **cada** Windows, en PowerShell como administrador:

```powershell
winget install --id Git.Git -e --silent --accept-package-agreements --accept-source-agreements
```

Cerrar y abrir PowerShell, y luego:

```powershell
git clone https://github.com/kashii1i/msc-rbac.git C:\msc-rbac\codigo
cd C:\msc-rbac\codigo\deploy\windows
powershell -ExecutionPolicy Bypass -File .\1-preparar-servidor.ps1
```

Instala IIS, el **.NET 10 Hosting Bundle** (módulo de ASP.NET Core para IIS) y el SDK de .NET 10.
Al terminar, cerrar y abrir PowerShell.

### 4.3 Windows 1: SQL Server

```powershell
cd C:\msc-rbac\codigo\deploy\windows
powershell -ExecutionPolicy Bypass -File .\2-instalar-sql.ps1
```

Descarga e instala SQL Server Express 2025 como instancia predeterminada (puerto 1433), con la contraseña de
`sa` generada en el Linux. Tarda de 5 a 10 minutos.

### 4.4 Las dos Windows: desplegar la API

Primero en la Windows 1, después en la Windows 2:

```powershell
cd C:\msc-rbac\codigo\deploy\windows
powershell -ExecutionPolicy Bypass -File .\3-desplegar-api.ps1 -Instancia api1   # en la Windows 1
powershell -ExecutionPolicy Bypass -File .\3-desplegar-api.ps1 -Instancia api2   # en la Windows 2
```

El script descarga la última versión del código, compila la API, crea el grupo de aplicaciones `msc-rbac` y el
sitio `msc-rbac-api` en el puerto 80, configura las variables de entorno y prueba `http://localhost/api/salud`.

En la Windows 1 (paso 3 del script) además:
- crea o actualiza la base `SecurityNetDemo` con los scripts de `database/` y los datos de prueba, ejecutando la API
  en modo `--solo-migrar` con la cuenta `sa`;
- crea o actualiza el usuario **`msc_rbac_app`** con permisos mínimos (RI-06, CP-38), con
  `deploy/windows/usuario-sql-app.sql`: lee, escribe y ejecuta procedimientos solo en `SecurityNetDemo`; no puede
  cambiar tablas, modificar la bitácora ni administrar el servidor.

Las dos API en IIS se conectan con `msc_rbac_app`. La contraseña de `sa` se usa solo durante el despliegue y no queda
en la configuración de IIS. Por eso **se despliega primero la Windows 1**.

Comprobación de los permisos, en la Windows 1:

```powershell
cd C:\msc-rbac\codigo\tests\carga
.\ejecutar-sql.ps1 ..\..\database\pruebas\permisos_usuario_app.sql
```

Debe terminar con `OK: msc_rbac_app tiene solo los permisos que la API necesita.`

### 4.6 Clave de la aplicación de prueba (consulta de permisos, T-22)

Las aplicaciones satélite consultan permisos con su código y una clave (CP-42). La clave de la aplicación de prueba
(la 10) queda solo en el Linux; a la base va su hash.

1. En el Linux: `bash /opt/msc-rbac/deploy/linux/clave-aplicacion.sh`
2. Copiar la línea que imprime (`.\4-clave-aplicacion.ps1 -Sistema 10 -Hash ...`) y pegarla en la Windows 1, en
   PowerShell como administrador. Debe decir `LISTO`.

### 4.7 Contraseña de las cuentas de prueba (repositorio público)

`database/rbac/004_cuentas_prueba.sql` crea `rsalas`, `ctorres`, `lrojas`, `mgarcia` y `jperez` con la contraseña de
desarrollo del portal simulado. Como el repositorio es público, en los servidores se reemplaza por una que no está en
el repositorio:

1. En el Linux: `bash /opt/msc-rbac/deploy/linux/clave-cuentas-prueba.sh` (la genera y la guarda en
   `/etc/msc-rbac/secretos.env` como `CLAVE_CUENTAS_PRUEBA`; imprime solo su hash).
2. En la Windows 1, PowerShell como administrador, pegar la línea que imprime
   (`.\5-clave-cuentas-prueba.ps1 -Hash ...`). Debe decir `LISTO: contraseña cambiada en 5 cuentas de prueba.`
3. Entregar la contraseña al profesor y al equipo por un canal aparte (`grep CLAVE_CUENTAS_PRUEBA /etc/msc-rbac/secretos.env`).
   Las pruebas automáticas contra los servidores la piden como `PRUEBAS_CLAVE`.

### 4.5 Comprobar

| Qué | Dónde |
|---|---|
| Portal | https://lcs-v2.alumnos.itlopez.com/ |
| Salud de la API | https://lcs-v2.alumnos.itlopez.com/api/salud |
| Qué Windows respondió | Encabezado `X-Instancia` de la respuesta anterior (alterna entre .11 y .12) |
| Buzón de prueba | https://lcs-v2.alumnos.itlopez.com/correo/ (usuario y clave en `CORREO_UI_AUTH`) |
| Consulta de permisos de las aplicaciones | En el Linux: `curl -si -H "X-Aplicacion: 10" -H "X-Clave-Aplicacion: $(grep CLAVE_APP_CARGA /etc/msc-rbac/secretos.env \| cut -d= -f2)" http://127.0.0.1/api/aplicaciones/permisos/lrojas` → `200`; la primera vez `X-Cache: MISS`, la segunda `HIT` |

## 5. Actualizar a una versión nueva

1. Linux: `cd /opt/msc-rbac && git pull && bash deploy/linux/instalar.sh` (actualiza el portal).
2. Cada Windows: `.\3-desplegar-api.ps1 -Instancia api1` (o `api2`). Descarga, compila y reemplaza la API.

Para desplegar una rama de prueba: en el Linux, `git checkout <rama>` antes del paso 1; en las Windows,
`-Rama <rama>` (y `-Repo <url>` si la rama está en un fork).

## 6. Operación y pruebas

| Para | Comando |
|---|---|
| Estado de nginx, Redis y Mailpit (Linux) | `systemctl status nginx redis-server mailpit` |
| Registros de nginx (Linux) | `tail -f /var/log/nginx/access.log` |
| Consultar Redis (Linux) | `redis-cli -a "$(grep REDIS /etc/msc-rbac/secretos.env | cut -d= -f2)"` |
| Ver la copia de permisos de un usuario en Redis (Linux) | En `redis-cli`: `GET msc-rbac:permisos:lrojas` y `GET msc-rbac:permisos-version:lrojas` |
| Probar RD-02 (sin caché) | En las dos Windows, variable `Permisos__UsarCache=false` en el grupo de aplicaciones y `Restart-WebAppPool msc-rbac` |
| Detener una API para probar CP-50 (Windows) | `Stop-WebAppPool msc-rbac` y luego `Start-WebAppPool msc-rbac` |
| Consultar SQL Server (Windows 1) | `sqlcmd -S localhost -U sa -C` (pide la contraseña), o SQL Server Management Studio |
| Registros de la API (Windows) | Visor de eventos → Registros de Windows → Aplicación |

## 7. Instalar en otros servidores

Los mismos scripts sirven en servidores propios: un Linux Debian 12 o Ubuntu 24.04 y dos Windows Server 2022 o
2025, en la misma red. Cambiar las IP con parámetros:

- Linux: `API1=<ip-windows-1> API2=<ip-windows-2> bash deploy/linux/instalar.sh`
  (y las IP de `allow` en `deploy/linux/nginx-msc-rbac.conf` se toman de las mismas variables).
- Windows: `.\2-instalar-sql.ps1 -PermitirDesde <ip-windows-1>,<ip-windows-2>` y
  `.\3-desplegar-api.ps1 -Instancia api1 -Sql <ip-windows-1> -Redis <ip-linux> -Correo <ip-linux>`.

## 8. Solución de problemas

| Síntoma | Causa probable | Qué hacer |
|---|---|---|
| El portal muestra "502 Bad Gateway" en `/api` | Ninguna Windows responde | En cada Windows, `.\3-desplegar-api.ps1` y revisar `http://localhost/api/salud` |
| IIS muestra "HTTP Error 500.19" | Falta el Hosting Bundle | Repetir `1-preparar-servidor.ps1` y ejecutar `iisreset` |
| IIS muestra "HTTP Error 500.30" | La API no pudo arrancar (SQL o Redis) | Visor de eventos; comprobar que SQL Server y Redis respondan |
| El script de Windows dice "La configuración no es válida" | La línea se pegó incompleta | En el Linux, `bash /opt/msc-rbac/deploy/linux/configuracion-windows.sh` y volver a copiar la línea completa |
| `configuracion-windows.sh` dice que falta `secretos.env` | El Linux no está configurado | Ejecutar primero `deploy/linux/instalar.sh` |
| La API responde 500 y el Visor de eventos dice "Login failed for user 'msc_rbac_app'" | Se desplegó la Windows 2 antes que la 1, o cambió `SQL_APP_PASSWORD` | Desplegar de nuevo la Windows 1 (`-Instancia api1`) y después la 2 |
| Error al descargar SQL Server Express | Cambió el enlace de Microsoft | Descargar "SQL Server Express 2025" a mano y dejar el instalador (`SQLEXPR_x64_ESN.exe` en Windows en español) en `C:\msc-rbac\sql` |

## 9. Pendientes conocidos

- El envío de correos queda configurado: `Correo__Servidor` y `Correo__Puerto` apuntan a Mailpit en el Linux, y
  `Portal__Url` (parámetro `-Portal`, por defecto `https://lcs-v2.alumnos.itlopez.com`) es la dirección con la que la
  API arma los enlaces de activación y recuperación. Lo usará la API desde la T-12 (HU17).
