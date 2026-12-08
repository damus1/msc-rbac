@echo off
setlocal
cd /d "%~dp0.."
title MSC RBAC - traer lo ultimo de GitHub
rem Deja la rama main igual a la del repositorio de Jose (upstream) y actualiza su copia en GitHub (origin).

echo [1/3] Trayendo los cambios del repositorio de Jose...
git fetch upstream || goto fallo

echo.
echo [2/3] Actualizando la rama main...
rem Los cambios sin guardar en commit se mantienen (mismo contenido en ambas ramas).
git checkout -B main upstream/main || goto fallo
git branch --set-upstream-to=origin/main main >nul
git log --oneline -5

echo.
echo [3/3] Actualizando su copia en GitHub...
git push origin main || goto fallo

echo.
echo LISTO: su computador y su GitHub quedaron al dia con el repositorio de Jose.
goto fin

:fallo
echo.
echo [ERROR] El paso anterior fallo. Tome una captura de esta ventana y enviela.

:fin
echo.
pause
