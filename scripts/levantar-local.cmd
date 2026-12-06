@echo off
setlocal
cd /d "%~dp0.."
title MSC RBAC - puesta en marcha local
echo ================================================
echo   MSC RBAC - puesta en marcha local
echo ================================================
echo.
where docker >nul 2>nul || (echo [ERROR] Docker no esta instalado. & goto fin)
where dotnet >nul 2>nul || (echo [ERROR] El SDK de .NET no esta instalado. & goto fin)
docker info >nul 2>nul || (echo [ERROR] Docker Desktop no esta abierto. Abralo, espere "Engine running" y vuelva a ejecutar este archivo. & goto fin)

set "PASS="
if exist .env for /f "usebackq tokens=1,* delims==" %%a in (".env") do if "%%a"=="SQL_SA_PASSWORD" set "PASS=%%b"

:pedir
if not "%PASS%"=="" goto subir
echo Elija una contrasena para SQL Server: 8 o mas caracteres, con mayuscula,
echo minuscula, numero y simbolo (por ejemplo Msc.Rbac#2026). No use %% ^& ^^ ni comillas.
set /p "PASS=Contrasena: "
goto pedir

:subir
> .env echo SQL_SA_PASSWORD=%PASS%
echo.
echo [1/5] Encendiendo SQL Server, Redis y el correo de prueba (la primera vez tarda)...
docker compose up -d || goto fallo
echo.
echo [2/5] Guardando la cadena de conexion fuera del codigo (user-secrets)...
dotnet user-secrets set "ConnectionStrings:Sql" "Server=localhost,1433;Database=SecurityNetDemo;User Id=sa;Password=%PASS%;TrustServerCertificate=True" --project src\Msc.Rbac.Api || goto fallo
echo.
echo [3/5] Compilando...
dotnet build MscRbac.slnx || goto fallo
echo.
echo [4/5] Ejecutando las pruebas...
dotnet test MscRbac.slnx --no-build || goto fallo
echo.
echo [5/5] Iniciando la API. Abra http://localhost:5080/api/salud
echo       Para detenerla presione Ctrl+C.
dotnet run --project src\Msc.Rbac.Api --no-build
goto fin

:fallo
echo.
echo [ERROR] El paso anterior fallo. Tome una captura de esta ventana y enviela.

:fin
echo.
pause
