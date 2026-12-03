#!/usr/bin/env bash
# Stop relay + Tailscale Funnel. Linux.
cd "$(dirname "$0")/.."
PID_FILE=.relay.pid

if [ -f "$PID_FILE" ] && kill "$(cat "$PID_FILE")" 2>/dev/null; then
  echo "Relay stopped."
else
  echo "Relay was not running."
fi
rm -f "$PID_FILE"

if [ -f .whisper.pid ] && kill "$(cat .whisper.pid)" 2>/dev/null; then echo "STT stopped."; fi
rm -f .whisper.pid

command -v tailscale >/dev/null && ./tunnel/tunnel.sh stop 2>/dev/null && echo "Tunnel stopped." || true
