#!/usr/bin/env bash
# Clave de una aplicación satélite para la consulta de permisos (T-22, CP-42).
#
# La clave se genera una sola vez y queda SOLO en este servidor, en /etc/msc-rbac/secretos.env (CLAVE_APP_CARGA),
# porque aquí corre la prueba de carga (tests/carga). A la base de datos va solo su hash SHA-256, que no es secreto:
# el script imprime la línea de PowerShell que hay que pegar en la Windows 1 para guardarlo.
#
# Uso (como root):  bash deploy/linux/clave-aplicacion.sh [codigo_aplicacion]     (por defecto, la 10)
set -euo pipefail
SECRETOS=/etc/msc-rbac/secretos.env
SISTEMA=${1:-10}

if [[ $EUID -ne 0 ]]; then
  echo "[ERROR] Ejecutar como root." >&2
  exit 1
fi
if [[ ! -f $SECRETOS ]]; then
  echo "[ERROR] Falta $SECRETOS: ejecute primero deploy/linux/instalar.sh" >&2
  exit 1
fi
if [[ ! $SISTEMA =~ ^[0-9]+$ ]]; then
  echo "[ERROR] El código de la aplicación debe ser un número (por ejemplo, 10)." >&2
  exit 1
fi

if ! grep -q '^CLAVE_APP_CARGA=' "$SECRETOS"; then
  # 24 bytes al azar en hexadecimal (48 caracteres): no se puede adivinar.
  echo "CLAVE_APP_CARGA=$(head -c 24 /dev/urandom | od -An -tx1 | tr -d ' \n')" >> "$SECRETOS"
  echo "Clave nueva guardada en $SECRETOS (CLAVE_APP_CARGA)."
fi

CLAVE=$(grep '^CLAVE_APP_CARGA=' "$SECRETOS" | head -n 1 | cut -d= -f2-)
HASH=$(printf '%s' "$CLAVE" | sha256sum | cut -d' ' -f1)

echo
echo "En la Windows 1 (10.80.0.11), PowerShell como administrador, pegue esta línea (solo lleva el hash):"
echo
echo "  cd C:\\msc-rbac\\codigo\\deploy\\windows; .\\4-clave-aplicacion.ps1 -Sistema $SISTEMA -Hash $HASH"
echo
echo "Para ver la clave (la usa la aplicación o la prueba de carga):  grep CLAVE_APP_CARGA $SECRETOS"
