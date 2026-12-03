#!/usr/bin/env bash
# One-time setup. Linux.
# Installs Node.js 22+ and cloudflared if missing, server packages, tokens, then the Cloudflare Tunnel.
# Usage: ./scripts/install.sh [hostname]      e.g. ./scripts/install.sh ctv.example.com
set -euo pipefail
cd "$(dirname "$0")/.."

node_ok() { command -v node >/dev/null && node -e "process.exit(+process.versions.node.split('.')[0] < 22)"; }

echo "== 1/4 Node.js 22+"
if node_ok; then
  echo "ok: node $(node -v)"
else
  # Official NodeSource repos (needs sudo). Other distros: https://nodejs.org/en/download
  if command -v apt-get >/dev/null; then
    curl -fsSL https://deb.nodesource.com/setup_22.x | sudo -E bash -
    sudo apt-get install -y nodejs
  elif command -v dnf >/dev/null; then
    curl -fsSL https://rpm.nodesource.com/setup_22.x | sudo bash -
    sudo dnf install -y nodejs
  else
    echo "Install Node.js 22+ manually: https://nodejs.org/en/download , then re-run this script." >&2
    exit 1
  fi
  node_ok || { echo "Node.js 22+ still not found." >&2; exit 1; }
fi

echo "== 2/4 cloudflared"
if command -v cloudflared >/dev/null; then
  echo "ok: $(cloudflared --version | head -1)"
else
  case "$(uname -m)" in
    x86_64|amd64) ARCH=amd64 ;;
    aarch64|arm64) ARCH=arm64 ;;
    armv7l|armhf) ARCH=arm ;;
    *) echo "Unsupported CPU $(uname -m). Install manually: https://developers.cloudflare.com/cloudflare-one/connections/connect-networks/downloads/" >&2; exit 1 ;;
  esac
  # Official release binary into ~/.local/bin (no sudo).
  mkdir -p "$HOME/.local/bin"
  curl -fsSL -o "$HOME/.local/bin/cloudflared" "https://github.com/cloudflare/cloudflared/releases/latest/download/cloudflared-linux-$ARCH"
  chmod +x "$HOME/.local/bin/cloudflared"
  export PATH="$HOME/.local/bin:$PATH"
  grep -q '.local/bin' "$HOME/.profile" 2>/dev/null || echo 'export PATH="$HOME/.local/bin:$PATH"' >> "$HOME/.profile"
  echo "ok: $(cloudflared --version | head -1)"
fi

echo "== 3/4 server packages + tokens"
npm install --omit=dev --no-audit --no-fund
node relay/token.mjs

echo "== 4/4 Cloudflare Tunnel (a browser window opens once to log in)"
chmod +x scripts/*.sh tunnel/*.sh whisper/*.sh 2>/dev/null || true
./tunnel/tunnel.sh setup "${1:-}"

cat <<'EOF'

Setup done. Next:
  1. Start everything:       ./scripts/start.sh        (prints the pairing QR)
  2. Start at every boot:    ./scripts/autostart.sh install   (optional)
  3. Voice input:            ./whisper/setup.sh        (optional)
  4. Build the plugin with the tunnel URL above (see README: 4-4, 5단계).
EOF
