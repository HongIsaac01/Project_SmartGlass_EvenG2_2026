# Expose the local relay (port 8788) over HTTPS with Tailscale Funnel. Windows.
# Works whether the relay runs on Windows or inside WSL2 (WSL forwards localhost to Windows).
# Usage: powershell -ExecutionPolicy Bypass -File tunnel\tunnel.ps1 [start|stop|status]
param([ValidateSet('start', 'stop', 'status')][string]$Action = 'start')
$ErrorActionPreference = 'Stop'
$Port = if ($env:PORT) { $env:PORT } else { 8788 }

if (-not (Get-Command tailscale -ErrorAction SilentlyContinue)) {
  Write-Error "tailscale not found. Install: winget install tailscale.tailscale  (or https://tailscale.com/download/windows)"
}

switch ($Action) {
  'start' {
    tailscale funnel --bg $Port
    Write-Host ""
    Write-Host "Relay URL (put this in app.json whitelist and the app):"
    (tailscale funnel status | Select-String -Pattern 'https://\S+' | Select-Object -First 1).Matches.Value
  }
  'stop'   { tailscale funnel --https=443 off }
  'status' { tailscale funnel status }
}
