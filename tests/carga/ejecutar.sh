#!/usr/bin/env bash
# Ejecuta la prueba de carga desde el servidor Linux (puerta de entrada), como pide el informe (10.5):
# k6 corre en la misma red que los servidores para no medir Internet.
#
# Uso (como root, en /opt/msc-rbac):
#   bash tests/carga/ejecutar.sh RD-01            # escalones de 5 minutos (unos 16 minutos en total)
#   DURACION=30s bash tests/carga/ejecutar.sh RD-01   # ensayo rápido
#   bash tests/carga/ejecutar.sh RD-04            # pide la cuenta de administrador para los cambios
#
# La clave de la aplicación de prueba se lee de /etc/msc-rbac/secretos.env (CLAVE_APP_CARGA); no está en el repositorio.
set -euo pipefail
cd "$(dirname "$0")/../.."
ESCENARIO="${1:-RD-01}"

if ! command -v k6 >/dev/null; then
  echo "Instalando k6..."
  apt-get install -y -qq gnupg ca-certificates >/dev/null
  curl -fsSL https://dl.k6.io/key.gpg | gpg --dearmor -o /usr/share/keyrings/k6-archive-keyring.gpg
  echo "deb [signed-by=/usr/share/keyrings/k6-archive-keyring.gpg] https://dl.k6.io/deb stable main" > /etc/apt/sources.list.d/k6.list
  apt-get update -qq && apt-get install -y -qq k6 >/dev/null
fi

# shellcheck disable=SC1091
source /etc/msc-rbac/secretos.env
if [[ -z "${CLAVE_APP_CARGA:-}" ]]; then
  echo "[ERROR] Falta CLAVE_APP_CARGA en /etc/msc-rbac/secretos.env (clave de la aplicación 10 para consultar permisos)."
  exit 1
fi

EXTRA=()
if [[ "$ESCENARIO" == "RD-04" ]]; then
  read -rp "Usuario administrador para los cambios: " ADMIN
  read -rsp "Contraseña: " CLAVE_ADMIN; echo
  EXTRA=(-e "ADMIN=$ADMIN" -e "CLAVE_ADMIN=$CLAVE_ADMIN")
fi
if [[ "$ESCENARIO" == "RD-03" ]]; then
  echo "RD-03: detenga Redis a mitad del escalón de 600 con:  systemctl stop redis-server"
  echo "       y vuelva a iniciarlo al terminar con:          systemctl start redis-server"
fi

ulimit -n 65535 || true
mkdir -p tests/carga/resultados
k6 run -e URL=http://127.0.0.1 -e ESCENARIO="$ESCENARIO" -e CLAVE_APP="$CLAVE_APP_CARGA" \
  -e DURACION="${DURACION:-5m}" "${EXTRA[@]}" tests/carga/consulta-permisos.js
