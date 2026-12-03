#!/usr/bin/env bash
# Expose the local relay (port 8788) over HTTPS with Tailscale Funnel. Linux.
# Usage: ./tunnel/tunnel.sh [start|stop|status]
set -euo pipefail
PORT="${PORT:-8788}"

if ! command -v tailscale >/dev/null; then
  echo "tailscale not found. Install: curl -fsSL https://tailscale.com/install.sh | sh" >&2
  exit 1
fi

case "${1:-start}" in
  start)
    tailscale funnel --bg "$PORT" || { echo "If permission denied, run once: sudo tailscale set --operator=\$USER" >&2; exit 1; }
    echo
    echo "Relay URL (put this in app.json whitelist and the app):"
    tailscale funnel status | grep -o 'https://[^ ]*' | head -1
    ;;
  stop)   tailscale funnel --https=443 off ;;
  status) tailscale funnel status ;;
  *) echo "usage: $0 [start|stop|status]" >&2; exit 1 ;;
esac
