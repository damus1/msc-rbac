#!/usr/bin/env bash
# Servidor Linux de aplicaciones (10.80.0.10): puerta de entrada del sistema.
#   - nginx: entrega el portal y reparte /api entre las dos Windows con IIS (granja IIS de MSC).
#   - Redis: memoria rápida de permisos y sesiones, compartida por las dos instancias de la API.
#   - Mailpit: buzón de correo de prueba (enlaces de activación y recuperación).
# Se puede ejecutar las veces que se quiera: instala lo que falta y actualiza el portal.
#
# Uso (como root):  bash deploy/linux/instalar.sh
# Variables opcionales: API1=10.80.0.11 API2=10.80.0.12 RAMA=main
set -euo pipefail
cd "$(dirname "$0")/../.."
RAIZ=$(pwd)
API1=${API1:-10.80.0.11}
API2=${API2:-10.80.0.12}
SECRETOS=/etc/msc-rbac/secretos.env

echo "[1/7] Paquetes del sistema..."
apt-get update -qq
apt-get install -y -qq nginx redis-server git curl ca-certificates openssl rsync >/dev/null
if ! node -v 2>/dev/null | grep -q '^v22'; then
  curl -fsSL https://deb.nodesource.com/setup_22.x | bash - >/dev/null
  apt-get install -y -qq nodejs >/dev/null
fi
if ! command -v mailpit >/dev/null; then
  bash < <(curl -fsSL https://raw.githubusercontent.com/axllent/mailpit/develop/install.sh) >/dev/null
fi

echo "[2/7] Secretos (se generan una sola vez; NO están en el repositorio, SEC-04)..."
if [[ ! -f $SECRETOS ]]; then
  aleatoria() { openssl rand -base64 48 | tr -dc 'A-Za-z0-9' | head -c "$1"; }
  install -d -m 700 /etc/msc-rbac
  touch "$SECRETOS" && chmod 600 "$SECRETOS"
  cat > "$SECRETOS" <<FIN
SQL_SA_PASSWORD=Msc-$(aleatoria 24)
SQL_APP_PASSWORD=App-$(aleatoria 24)
REDIS_PASSWORD=$(aleatoria 32)
CORREO_UI_AUTH=revisor:$(aleatoria 16)
FIN
fi
# Instalaciones anteriores no tenían la contraseña del usuario de la API en SQL Server (RI-06): se agrega una vez.
if ! grep -q '^SQL_APP_PASSWORD=' "$SECRETOS"; then
  echo "SQL_APP_PASSWORD=App-$(openssl rand -base64 48 | tr -dc 'A-Za-z0-9' | head -c 24)" >> "$SECRETOS"
fi
if grep -q 'CAMBIAR' "$SECRETOS"; then
  echo "ERROR: $SECRETOS todavía tiene valores CAMBIAR de la plantilla. Escriba las contraseñas y repita." >&2
  exit 1
fi
# shellcheck disable=SC1090
source "$SECRETOS"
# Las contraseñas no se publican por la red (SEC-04): se copian a mano a cada Windows
# con deploy/linux/configuracion-windows.sh. Se borra la copia que dejaban versiones anteriores.
rm -f /var/lib/msc-rbac/configuracion-windows

echo "[3/7] Redis (escucha en la red interna, con contraseña)..."
CONF=/etc/redis/redis.conf
sed -i '/# >>> msc-rbac/,/# <<< msc-rbac/d' "$CONF"
cat >> "$CONF" <<FIN
# >>> msc-rbac (lo escribe deploy/linux/instalar.sh)
bind 0.0.0.0
requirepass ${REDIS_PASSWORD}
maxmemory 256mb
maxmemory-policy allkeys-lru
# <<< msc-rbac
FIN
systemctl restart redis-server
systemctl enable redis-server >/dev/null

echo "[4/7] Buzón de correo de prueba (Mailpit)..."
cat > /etc/systemd/system/mailpit.service <<FIN
[Unit]
Description=Mailpit - buzon de correo de prueba (MSC RBAC)
After=network.target

[Service]
Environment=MP_UI_AUTH=${CORREO_UI_AUTH}
ExecStart=/usr/local/bin/mailpit --listen 127.0.0.1:8025 --smtp 0.0.0.0:1025 --webroot /correo/ --smtp-auth-accept-any --smtp-auth-allow-insecure
Restart=always
DynamicUser=yes

[Install]
WantedBy=multi-user.target
FIN
systemctl daemon-reload
systemctl enable --now mailpit >/dev/null
systemctl restart mailpit

echo "[5/7] Compilando el portal (usa siempre la API real)..."
cd "$RAIZ/web"
rm -f .env.local
npm ci --no-audit --no-fund --loglevel=error
npm run build >/dev/null
install -d /var/www/msc-rbac
rsync -a --delete --chmod=D755,F644 dist/ /var/www/msc-rbac/
cd "$RAIZ"

echo "[6/7] nginx (portal + reparto de /api entre ${API1} y ${API2})..."
sed -e "s/__API1__/${API1}/" -e "s/__API2__/${API2}/" deploy/linux/nginx-msc-rbac.conf > /etc/nginx/sites-available/msc-rbac
ln -sf /etc/nginx/sites-available/msc-rbac /etc/nginx/sites-enabled/msc-rbac
rm -f /etc/nginx/sites-enabled/default
nginx -t
systemctl reload nginx

echo "[7/7] Revisión..."
for h in "$API1" "$API2"; do
  if curl -fs -m 5 "http://$h/api/salud" -o /dev/null; then echo "  API en $h: responde"; else echo "  API en $h: todavía no responde (falta desplegarla en esa Windows)"; fi
done
redis-cli -a "$REDIS_PASSWORD" --no-auth-warning ping | sed 's/^/  Redis: /'
echo
echo "LISTO. Portal: https://lcs-v2.alumnos.itlopez.com/  ·  Buzón: /correo/ (usuario y clave en $SECRETOS)"
echo "Contraseñas para las Windows (${API1} y ${API2}): ejecute  bash $RAIZ/deploy/linux/configuracion-windows.sh"
echo "y pegue la línea cuando el script de Windows la pida. No viajan por la red."
