@echo off
setlocal
cd /d "%~dp0..\web"
title MSC RBAC - pruebas del portal (Playwright)
rem Corre las pruebas de punta a punta del Hito 1 en Microsoft Edge a 1366 x 768 (plan de pruebas, seccion 10.1).
rem Sin argumentos usa el portal en modo simulado. Para probar contra la API real, con el portal ya levantado:
rem   .\scripts\probar-web.cmd http://localhost:5173
rem Contra los servidores (pide el usuario y clave del buzon Mailpit):
rem   .\scripts\probar-web.cmd https://lcs-v2.alumnos.itlopez.com
where npm >nul 2>nul || (echo [ERROR] Node.js no esta instalado. Instale la version LTS desde nodejs.org & goto fin)

echo [1/2] Revisando dependencias...
call npm install --no-fund --no-audit || goto fallo

echo.
echo [2/2] Ejecutando pruebas...
if not "%~1"=="" set PORTAL_URL=%~1
rem Contra los servidores, los enlaces se leen del buzon Mailpit, que pide usuario y clave (MP_UI_AUTH en el Linux).
if defined PORTAL_URL if not defined BUZON_AUTH set /p BUZON_AUTH=Usuario y clave del buzon Mailpit (usuario:clave): 
rem La contrasena de las cuentas de prueba de los servidores no esta en el repositorio.
if defined PORTAL_URL if not defined PRUEBAS_CLAVE set /p PRUEBAS_CLAVE=Contrasena de las cuentas de prueba del servidor (CLAVE_CUENTAS_PRUEBA en el Linux): 
call npx playwright test
if errorlevel 1 (
  echo.
  echo Hay pruebas fallidas. Se abre el informe con capturas de cada falla.
  call npx playwright show-report informe-pruebas
  goto fallo
)
echo.
echo LISTO: todas las pruebas pasaron. El informe queda en web\informe-pruebas\index.html
goto fin

:fallo
echo.
echo [ERROR] Tome una captura de esta ventana y enviela.

:fin
echo.
pause
