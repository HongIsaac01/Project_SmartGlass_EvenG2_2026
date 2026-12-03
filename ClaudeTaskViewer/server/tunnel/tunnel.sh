#!/usr/bin/env bash
# Cloudflare Tunnel for the relay: https://<your hostname> -> http://localhost:8788. Linux.
# Usage: ./tunnel/tunnel.sh setup [hostname] | start | stop | status
#   setup  once: log in to Cloudflare, create the tunnel, point <hostname> (a domain on your
#          Cloudflare account, e.g. ctv.example.com) at it, save both to .env
set -euo pipefail
cd "$(dirname "$0")/.."
PORT="${PORT:-8788}"
PID_FILE=.tunnel.pid
CERT="$HOME/.cloudflared/cert.pem"

command -v cloudflared >/dev/null || { echo "cloudflared not found. Run scripts/install.sh, or see https://developers.cloudflare.com/cloudflare-one/connections/connect-networks/downloads/" >&2; exit 1; }

env_get() { grep -E "^$1=" .env 2>/dev/null | tail -1 | cut -d= -f2- || true; }
env_set() {
  touch .env
  if grep -qE "^$1=" .env; then sed -i "s|^$1=.*|$1=$2|" .env; else echo "$1=$2" >> .env; fi
}

NAME="$(env_get CTV_TUNNEL_NAME)"; NAME="${NAME:-claude-task-viewer}"
HOST="$(env_get CTV_TUNNEL_HOSTNAME)"

case "${1:-start}" in
  setup)
    HOST="${2:-$HOST}"
    [ -n "$HOST" ] || read -rp "Hostname for the relay on your Cloudflare domain (e.g. ctv.example.com): " HOST
    [[ "$HOST" =~ ^[A-Za-z0-9.-]+\.[A-Za-z]{2,}$ ]] || { echo "Not a hostname: $HOST" >&2; exit 1; }
    [ -f "$CERT" ] || cloudflared tunnel login                      # opens the browser once
    cloudflared tunnel info "$NAME" >/dev/null 2>&1 || cloudflared tunnel create "$NAME"
    cloudflared tunnel route dns --overwrite-dns "$NAME" "$HOST"
    env_set CTV_TUNNEL_NAME "$NAME"
    env_set CTV_TUNNEL_HOSTNAME "$HOST"
    echo
    echo "Tunnel ready. Relay URL: https://$HOST"
    echo "Put it in ClaudeTaskViewer/.env:  CTV_RELAY_ORIGINS=https://$HOST"
    ;;
  start)
    [ -n "$HOST" ] || { echo "Tunnel not set up yet. Run: ./tunnel/tunnel.sh setup" >&2; exit 1; }
    if [ -f "$PID_FILE" ] && kill -0 "$(cat "$PID_FILE")" 2>/dev/null; then
      echo "Tunnel already running: https://$HOST"
    else
      nohup cloudflared tunnel --no-autoupdate run --url "http://localhost:$PORT" "$NAME" >> tunnel.log 2>&1 &
      echo $! > "$PID_FILE"
      sleep 2
      kill -0 "$(cat "$PID_FILE")" 2>/dev/null || { echo "Tunnel failed to start, see tunnel.log" >&2; tail -5 tunnel.log >&2; exit 1; }
      echo "Tunnel started: https://$HOST (log: tunnel.log)"
    fi
    ;;
  stop)
    if [ -f "$PID_FILE" ] && kill "$(cat "$PID_FILE")" 2>/dev/null; then echo "Tunnel stopped."; fi
    rm -f "$PID_FILE"
    ;;
  status)
    if [ -f "$PID_FILE" ] && kill -0 "$(cat "$PID_FILE")" 2>/dev/null; then echo "running: https://$HOST"; else echo "stopped"; fi
    ;;
  *) echo "usage: $0 setup [hostname] | start | stop | status" >&2; exit 1 ;;
esac
