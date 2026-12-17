#!/usr/bin/env bash
# Contraseña de las cuentas de prueba del portal en los servidores (rsalas, ctorres, lrojas, mgarcia, jperez).
#
# El repositorio es público: la contraseña de desarrollo de database/rbac/004_cuentas_prueba.sql no puede ser la
# del ambiente de evaluación (A3, secretos fuera del repositorio). Este script genera una contraseña nueva, la guarda
# SOLO en /etc/msc-rbac/secretos.env (CLAVE_CUENTAS_PRUEBA) y calcula su hash en el mismo formato que usa la API
# (ASP.NET Identity v3: PBKDF2-HMAC-SHA512, 100.000 iteraciones, sal de 16 bytes). Imprime la línea de PowerShell
# que guarda ese hash en la Windows 1; la contraseña no viaja.
#
# Uso (como root):  bash deploy/linux/clave-cuentas-prueba.sh
# Para entregarla al profesor o al equipo:  grep CLAVE_CUENTAS_PRUEBA /etc/msc-rbac/secretos.env
set -euo pipefail
SECRETOS=/etc/msc-rbac/secretos.env

if [[ $EUID -ne 0 ]]; then
  echo "[ERROR] Ejecutar como root." >&2
  exit 1
fi
if [[ ! -f $SECRETOS ]]; then
  echo "[ERROR] Falta $SECRETOS: ejecute primero deploy/linux/instalar.sh" >&2
  exit 1
fi

if ! grep -q '^CLAVE_CUENTAS_PRUEBA=' "$SECRETOS"; then
  # 16 letras y números al azar + un sufijo que cumple la política (12+ caracteres, no solo números).
  NUEVA="$(openssl rand -base64 48 | tr -dc 'A-Za-z0-9' | head -c 16).Msc"
  echo "CLAVE_CUENTAS_PRUEBA=$NUEVA" >> "$SECRETOS"
  echo "Contraseña nueva guardada en $SECRETOS (CLAVE_CUENTAS_PRUEBA)."
fi
CLAVE=$(grep '^CLAVE_CUENTAS_PRUEBA=' "$SECRETOS" | head -n 1 | cut -d= -f2-)

SAL=$(openssl rand -hex 16)
SUBCLAVE=$(openssl kdf -keylen 32 -kdfopt digest:SHA512 -kdfopt "pass:$CLAVE" -kdfopt "hexsalt:$SAL" \
  -kdfopt iter:100000 PBKDF2 | tr -d ':')
# Formato v3: 0x01 | PRF=2 (HMACSHA512) | iteraciones=100000 | largo de la sal=16 | sal | subclave
HEX="01""00000002""000186A0""00000010""$SAL""$SUBCLAVE"
HASH=$(printf '%b' "$(printf '%s' "$HEX" | sed 's/../\\x&/g')" | base64 -w 0)

echo
echo "En la Windows 1 (10.80.0.11), PowerShell como administrador, ejecute esta línea (solo lleva el hash):"
echo
echo "  cd C:\\msc-rbac\\codigo\\deploy\\windows; .\\5-clave-cuentas-prueba.ps1 -Hash $HASH"
echo
echo "Las cinco cuentas de prueba quedan con esa contraseña. Para verla:  grep CLAVE_CUENTAS_PRUEBA $SECRETOS"
