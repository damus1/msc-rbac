@echo off
setlocal
cd /d "%~dp0..\web"
title MSC RBAC - revisar portal web
rem Hace en el computador lo mismo que el pipeline con el portal: estilo, formato y compilacion.
where npm >nul 2>nul || (echo [ERROR] Node.js no esta instalado. Instale la version LTS desde nodejs.org & goto fin)

echo [1/4] Instalando dependencias...
call npm install --no-fund --no-audit || goto fallo

echo.
echo [2/4] Revisando reglas de codigo (ESLint)...
call npm run lint || goto fallo

echo.
echo [3/4] Revisando formato (Prettier)...
call npm run formato:revisar || (echo Para corregir el formato ejecute: cd web ^& npm run formato & goto fallo)

echo.
echo [4/4] Compilando el portal...
call npm run build || goto fallo

echo.
echo LISTO: el portal pasa las mismas revisiones del pipeline.
goto fin

:fallo
echo.
echo [ERROR] El paso anterior fallo. Tome una captura de esta ventana y enviela.

:fin
echo.
pause
