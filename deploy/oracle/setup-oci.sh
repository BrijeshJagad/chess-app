#!/usr/bin/env bash
set -euo pipefail

echo "=== 1/4: Installing prerequisites & Docker ==="
sudo apt-get update -y
sudo apt-get install -y ca-certificates curl gnupg git iptables-persistent

if ! command -v docker >/dev/null 2>&1; then
  curl -fsSL https://get.docker.com | sudo sh
  sudo usermod -aG docker "$USER"
fi

echo "=== 2/4: Opening ports 80 and 443 in OS firewall (OCI Ubuntu default iptables) ==="
# Oracle Ubuntu images include a REJECT rule in INPUT chain; insert ACCEPT before it.
sudo iptables -C INPUT -p tcp --dport 80 -j ACCEPT 2>/dev/null || \
  sudo iptables -I INPUT 6 -m state --state NEW -p tcp --dport 80 -j ACCEPT
sudo iptables -C INPUT -p tcp --dport 443 -j ACCEPT 2>/dev/null || \
  sudo iptables -I INPUT 6 -m state --state NEW -p tcp --dport 443 -j ACCEPT
sudo iptables -C INPUT -p udp --dport 443 -j ACCEPT 2>/dev/null || \
  sudo iptables -I INPUT 6 -m state --state NEW -p udp --dport 443 -j ACCEPT
sudo netfilter-persistent save

echo "=== 3/4: Preparing .env.oci ==="
SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
if [ ! -f "$SCRIPT_DIR/.env.oci" ]; then
  cp "$SCRIPT_DIR/.env.oci.example" "$SCRIPT_DIR/.env.oci"
  echo "Created $SCRIPT_DIR/.env.oci — edit DOMAIN before starting if you have a domain."
fi

echo "=== 4/4: Done ==="
echo "Log out and back in if Docker says permission denied, then run:"
echo "  cd $SCRIPT_DIR"
echo "  sudo docker compose up -d --build"
echo "  sudo docker compose logs -f grandmaster-club"
echo ""
echo "Reminder: Also open TCP 80 & 443 (and UDP 443 optional) in the OCI Console:"
echo "  Networking -> Virtual Cloud Networks -> Your VCN -> Subnet -> Security List -> Ingress Rules"
