@echo off
setlocal
cd /d "%~dp0..\web"
title MSC RBAC - capturas del manual de usuario
rem Toma las capturas que faltaban en el manual de usuario y las deja en docs\manual.
rem Sin argumentos usa el portal en modo simulado. Para tomarlas del portal desplegado:
rem   .\scripts\capturas-manual.cmd https://lcs-v2.alumnos.itlopez.com
where npm >nul 2>nul || (echo [ERROR] Node.js no esta instalado. Instale la version LTS desde nodejs.org & goto fin)

echo [1/2] Revisando dependencias...
call npm install --no-fund --no-audit || goto fallo

echo.
echo [2/2] Tomando capturas...
if not "%~1"=="" set PORTAL_URL=%~1
if defined PORTAL_URL if not defined BUZON_AUTH set /p BUZON_AUTH=Usuario y clave del buzon Mailpit (usuario:clave): 
rem La contrasena de las cuentas de prueba de los servidores no esta en el repositorio.
if defined PORTAL_URL if not defined PRUEBAS_CLAVE set /p PRUEBAS_CLAVE=Contrasena de las cuentas de prueba del servidor (CLAVE_CUENTAS_PRUEBA en el Linux): 
call npx playwright test --config playwright.capturas.config.ts || goto fallo
echo.
echo LISTO: capturas en docs\manual (y sus marcadores en docs\manual\marcadores.json)
goto fin

:fallo
echo.
echo [ERROR] Tome una captura de esta ventana y enviela.

:fin
echo.
pause
