@echo off
setlocal
cd /d "%~dp0..\web"
title MSC RBAC - portal web
where npm >nul 2>nul || (echo [ERROR] Node.js no esta instalado. Instale la version LTS desde nodejs.org & goto fin)
if not exist .env.local copy .env.example .env.local >nul
if not exist node_modules (
  echo Instalando dependencias del portal ^(solo la primera vez^)...
  call npm install || goto fallo
)
echo.
echo Abriendo el portal en http://localhost:5173 - Ctrl+C para detener
call npm run dev -- --open
goto fin
:fallo
echo.
echo [ERROR] El paso anterior fallo. Tome una captura de esta ventana y enviela.
:fin
echo.
pause
