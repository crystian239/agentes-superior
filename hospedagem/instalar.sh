#!/bin/bash
# Instala ou atualiza o hotel numa VPS Ubuntu nova: Node, o código, um serviço que religa sozinho e HTTPS.
#   sudo bash instalar.sh                  endereço https://<ip-com-traços>.sslip.io
#   sudo bash instalar.sh hotel.meu.com    domínio próprio, já apontando para a VPS
set -euo pipefail
[ "$(id -u)" = 0 ] || { echo "Rode com sudo."; exit 1; }

REPO=https://github.com/crystian239/agentes-superior.git
RAMO=main
PASTA=/opt/hotel

apt-get update
apt-get install -y ca-certificates curl git caddy openssl
if ! command -v node >/dev/null || [ "$(node -p 'process.versions.node.split(".")[0]')" -lt 24 ]; then
    curl -fsSL https://deb.nodesource.com/setup_24.x | bash -
    apt-get install -y nodejs
fi

if [ -d "$PASTA/.git" ]; then
    git -C "$PASTA" fetch origin "$RAMO:refs/remotes/origin/$RAMO"
    git -C "$PASTA" switch "$RAMO"
    git -C "$PASTA" merge --ff-only "origin/$RAMO"
else git clone --depth 1 -b "$RAMO" "$REPO" "$PASTA"; fi

# O serviço só escreve em cache/ (contas, salas e assets); o código fica com o root.
id hotel >/dev/null 2>&1 || useradd --system --no-create-home hotel
mkdir -p "$PASTA/cache"
chown -R hotel: "$PASTA/cache"
[ -f "$PASTA/.env" ] || echo "CONVITE=$(openssl rand -hex 8)" > "$PASTA/.env"
chown root:hotel "$PASTA/.env"
chmod 640 "$PASTA/.env"

cat > /etc/systemd/system/hotel.service <<FIM
[Unit]
Description=Hotel Aurora
After=network-online.target
Wants=network-online.target

[Service]
User=hotel
WorkingDirectory=$PASTA
ExecStart=$(command -v node) --env-file=.env servidor.mjs
Restart=always
RestartSec=10

[Install]
WantedBy=multi-user.target
FIM
systemctl daemon-reload
systemctl enable hotel
systemctl restart hotel

DOMINIO="${1:-$(curl -4 -fsS https://api.ipify.org | tr . -).sslip.io}"
[ -f /etc/caddy/Caddyfile.original ] || cp /etc/caddy/Caddyfile /etc/caddy/Caddyfile.original
printf '%s {\n\treverse_proxy 127.0.0.1:3000\n}\n' "$DOMINIO" > /etc/caddy/Caddyfile
systemctl restart caddy

# As imagens da Oracle vêm com as portas 80 e 443 fechadas no próprio sistema.
for porta in 80 443; do
    iptables -C INPUT -p tcp --dport "$porta" -j ACCEPT 2>/dev/null || iptables -I INPUT -p tcp --dport "$porta" -j ACCEPT
    if command -v ufw >/dev/null; then ufw allow "$porta/tcp"; fi
done
if command -v netfilter-persistent >/dev/null; then netfilter-persistent save; fi

echo
echo "Endereço: https://$DOMINIO"
grep '^CONVITE=' "$PASTA/.env" || echo "Sem CONVITE no .env: qualquer um cria conta."
echo "A primeira partida baixa os dados do jogo. Acompanhe com: journalctl -u hotel -f"
