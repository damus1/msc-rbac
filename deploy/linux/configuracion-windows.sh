#!/usr/bin/env bash
# Muestra la "configuración para las Windows": las contraseñas de SQL Server (sa y el usuario de la API) y Redis en
# una sola línea, para copiarla a mano en cada Windows cuando 2-instalar-sql.ps1 o 3-desplegar-api.ps1 la pidan.
# No se publica por la red (SEC-04). Solo root puede leer /etc/msc-rbac/secretos.env.
set -euo pipefail
SECRETOS=/etc/msc-rbac/secretos.env
if [[ $EUID -ne 0 ]]; then echo "Ejecútelo como root." >&2; exit 1; fi
if [[ ! -f $SECRETOS ]]; then echo "Falta $SECRETOS: ejecute primero deploy/linux/instalar.sh." >&2; exit 1; fi
# Contraseña del usuario de la API en SQL Server (RI-06): se genera la primera vez, si la instalación es anterior.
if ! grep -q '^SQL_APP_PASSWORD=' "$SECRETOS"; then
  echo "SQL_APP_PASSWORD=App-$(openssl rand -base64 48 | tr -dc 'A-Za-z0-9' | head -c 24)" >> "$SECRETOS"
fi
# shellcheck disable=SC1090
source "$SECRETOS"
printf 'SQL_SA_PASSWORD=%s;SQL_APP_PASSWORD=%s;REDIS_PASSWORD=%s' "$SQL_SA_PASSWORD" "$SQL_APP_PASSWORD" "$REDIS_PASSWORD" | base64 -w0
echo
