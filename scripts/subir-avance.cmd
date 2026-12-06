@echo off
setlocal
cd /d "%~dp0.."
title MSC RBAC - subir avance a GitHub
echo ================================================
echo   Subir el avance T-08 / T-09 a GitHub
echo ================================================
echo.
where git >nul 2>nul || (echo [ERROR] Git no esta instalado. & goto fin)

rem Identidad del commit (solo para este repositorio) si no esta configurada
set "NOMBRE="
for /f "delims=" %%n in ('git config user.name') do set "NOMBRE=%%n"
if "%NOMBRE%"=="" (
  git config user.name "Catalina Cubillos"
  git config user.email "97562836+damus1@users.noreply.github.com"
  echo Identidad del commit configurada para este repositorio.
)

echo [1/4] Creando la rama feat/T08-T09-base...
git checkout -b feat/T08-T09-base 2>nul || git checkout feat/T08-T09-base || goto fallo

echo.
echo [2/4] Archivos que se van a subir:
git add -A || goto fallo
git status --short
git diff --cached --name-only | findstr /i /r "\.env$" >nul && (echo [ERROR] Se intento subir un archivo .env con la contrasena. Se cancela. & goto fallo)

echo.
echo [3/4] Creando el commit...
git commit -m "feat: ambiente local, esquema rbac, bitacora y motor de permisos (T-08, T-09)" -m "Ambiente local con docker-compose (SQL Server 2022, Redis 7, Mailpit), script de puesta en marcha y guia docs/DESARROLLO.md. Esquema rbac segun la seccion 7 del informe EVA 2 con RI-01 a RI-10, bitacora ledger de solo agregado, tabla de cambios pendientes SQL a Redis (D-12) y datos semilla del plan de pruebas. Base demo del taller en database/legado. Inicializador que aplica los scripts al arrancar, endpoint /api/salud y motor de permisos con 6 pruebas unitarias." -m "Avanza #1. Cierra #2." -m "Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>" -m "Claude-Session: https://claude.ai/code/session_01CEPadGc2cfgJbh6H6qTkyG" || goto fallo

echo.
echo [4/4] Subiendo a GitHub (si se abre una ventana de inicio de sesion, entre con su cuenta damus1)...
git push -u origin feat/T08-T09-base || goto fallo

echo.
echo LISTO: el avance quedo en GitHub en la rama feat/T08-T09-base.
goto fin

:fallo
echo.
echo [ERROR] El paso anterior fallo. Tome una captura de esta ventana y enviela.

:fin
echo.
pause
