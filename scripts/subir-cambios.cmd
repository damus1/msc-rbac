@echo off
setlocal
cd /d "%~dp0.."
title MSC RBAC - subir cambios a GitHub
rem Uso: .\scripts\subir-cambios.cmd nombre-de-rama "mensaje del commit"
if "%~1"=="" (echo Uso: .\scripts\subir-cambios.cmd nombre-de-rama "mensaje del commit" & goto fin)
if "%~2"=="" (echo Falta el mensaje del commit. & goto fin)

echo [1/4] Rama %~1...
git checkout -b %~1 2>nul || git checkout %~1 || goto fallo

echo.
echo [2/4] Archivos que se van a subir:
git add -A || goto fallo
git status --short
git diff --cached --name-only | findstr /i /r "\.env$" >nul && (echo [ERROR] Se intento subir un archivo .env con la contrasena. Se cancela. & goto fallo)

echo.
echo [3/4] Commit...
git commit -m "%~2" -m "Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>" -m "Claude-Session: https://claude.ai/code/session_01CEPadGc2cfgJbh6H6qTkyG" || goto fallo

echo.
echo [4/4] Subiendo a GitHub...
git push -u origin %~1 || goto fallo
echo.
echo LISTO: los cambios quedaron en GitHub en la rama %~1.
goto fin

:fallo
echo.
echo [ERROR] El paso anterior fallo. Tome una captura de esta ventana y enviela.

:fin
echo.
pause
