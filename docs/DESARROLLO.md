# Puesta en marcha local (desarrollo)

Guía para levantar el sistema en un computador con Windows, para programar y probar. La instalación en los
servidores del profesor está en el manual de despliegue (`docs/DESPLIEGUE.md`).

## 1. Requisitos

| Herramienta | Versión | Para qué |
|---|---|---|
| .NET SDK | 10 | Compilar y ejecutar la API |
| Docker Desktop | Reciente | SQL Server, Redis y el buzón de correo de prueba |
| Git | Reciente | Obtener el código |
| Node.js | LTS (22) | Portal React y pruebas de punta a punta |

Comprobar en PowerShell:

```powershell
dotnet --version     # debe empezar con 10.
docker --version
```

## 2. Levantar SQL Server, Redis y el correo de prueba

En la carpeta del repositorio:

```powershell
copy .env.example .env
notepad .env          # escribir una contraseña, por ejemplo: Msc.Rbac#2026
docker compose up -d
docker compose ps     # los tres servicios deben aparecer "running"
```

## 3. Guardar la cadena de conexión (fuera del repositorio)

Usar la **misma contraseña** del archivo `.env`:

```powershell
cd src\Msc.Rbac.Api
dotnet user-secrets set "ConnectionStrings:Sql" "Server=localhost,1433;Database=SecurityNetDemo;User Id=sa;Password=AQUI_LA_CONTRASEÑA;TrustServerCertificate=True"
cd ..\..
```

## 4. Compilar y probar

```powershell
dotnet build MscRbac.slnx
dotnet test MscRbac.slnx
```

## 5. Ejecutar la API

```powershell
dotnet run --project src\Msc.Rbac.Api
```

Al arrancar, la API crea la base `SecurityNetDemo` y aplica los scripts de `database/`
(primero la base legada del taller y luego el esquema `rbac`). Cada script se aplica una
sola vez y queda registrado en `dbo.script_aplicado`.

Abrir en el navegador: <http://localhost:5080/api/salud>

Resultado esperado:

```json
{ "sql": "OK", "redis": "OK", "horaServidorUtc": "..." }
```

## 6. Volver a empezar desde cero

```powershell
docker compose down -v   # borra también los datos de SQL Server
docker compose up -d
```

## Datos de prueba

| Usuario | Rol / situación |
|---|---|
| rsalas, ctorres | Administradores TI |
| lrojas, jperez, mgarcia, admin | Colaboradores con perfiles migrados |
| nuevo01 | Solo existe en el directorio simulado (CP-05) |
| noexiste | No existe en ninguna parte (CP-26, CP-49) |
| csoto | Usuario legado no vigente |
