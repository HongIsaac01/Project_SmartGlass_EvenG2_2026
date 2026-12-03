# Cloudflare Tunnel for the relay: https://<your hostname> -> http://localhost:8788. Windows (also for WSL users).
# Usage: powershell -ExecutionPolicy Bypass -File tunnel\tunnel.ps1 setup [hostname] | start | stop | status
#   setup  once: log in to Cloudflare, create the tunnel, point <hostname> (a domain on your
#          Cloudflare account, e.g. ctv.example.com) at it, save both to .env
param([ValidateSet('setup', 'start', 'stop', 'status')][string]$Action = 'start', [string]$Hostname = '')
$ErrorActionPreference = 'Stop'
Set-Location (Join-Path $PSScriptRoot '..')
$Port = if ($env:PORT) { $env:PORT } else { 8788 }
$PidFile = '.tunnel.pid'
$Cert = Join-Path $env:USERPROFILE '.cloudflared\cert.pem'

if (-not (Get-Command cloudflared -ErrorAction SilentlyContinue)) {
  Write-Error "cloudflared not found. Run scripts\install.bat, or see https://developers.cloudflare.com/cloudflare-one/connections/connect-networks/downloads/"
}

function Get-EnvValue($key) {
  if (-not (Test-Path .env)) { return '' }
  $line = Get-Content .env | Where-Object { $_ -match "^$key=" } | Select-Object -Last 1
  if ($line) { return $line.Substring($key.Length + 1) } else { return '' }
}
function Set-EnvValue($key, $value) {
  $lines = @(if (Test-Path .env) { Get-Content .env | Where-Object { $_ -notmatch "^$key=" } })
  $lines += "$key=$value"
  Set-Content -Path .env -Value $lines -Encoding ascii
}
function Test-Running {
  if (-not (Test-Path $PidFile)) { return $false }
  return [bool](Get-Process -Id (Get-Content $PidFile) -ErrorAction SilentlyContinue)
}

$Name = Get-EnvValue 'CTV_TUNNEL_NAME'; if (-not $Name) { $Name = 'claude-task-viewer' }
$TunnelHost = Get-EnvValue 'CTV_TUNNEL_HOSTNAME'

switch ($Action) {
  'setup' {
    if ($Hostname) { $TunnelHost = $Hostname }
    if (-not $TunnelHost) { $TunnelHost = Read-Host 'Hostname for the relay on your Cloudflare domain (e.g. ctv.example.com)' }
    if ($TunnelHost -notmatch '^[A-Za-z0-9.-]+\.[A-Za-z]{2,}$') { Write-Error "Not a hostname: $TunnelHost" }
    if (-not (Test-Path $Cert)) { cloudflared tunnel login }            # opens the browser once
    cloudflared tunnel info $Name *> $null
    if ($LASTEXITCODE -ne 0) { cloudflared tunnel create $Name; if ($LASTEXITCODE -ne 0) { exit 1 } }
    cloudflared tunnel route dns --overwrite-dns $Name $TunnelHost; if ($LASTEXITCODE -ne 0) { exit 1 }
    Set-EnvValue 'CTV_TUNNEL_NAME' $Name
    Set-EnvValue 'CTV_TUNNEL_HOSTNAME' $TunnelHost
    Write-Host ""
    Write-Host "Tunnel ready. Relay URL: https://$TunnelHost"
    Write-Host "Put it in ClaudeTaskViewer\.env:  CTV_RELAY_ORIGINS=https://$TunnelHost"
  }
  'start' {
    if (-not $TunnelHost) { Write-Error 'Tunnel not set up yet. Run: tunnel\tunnel.ps1 setup' }
    if (Test-Running) { Write-Host "Tunnel already running: https://$TunnelHost"; break }
    $p = Start-Process cloudflared -ArgumentList 'tunnel', '--no-autoupdate', 'run', '--url', "http://localhost:$Port", $Name `
      -WindowStyle Hidden -RedirectStandardError 'tunnel.log' -PassThru
    Set-Content $PidFile $p.Id
    Start-Sleep 2
    if (-not (Test-Running)) { Write-Error 'Tunnel failed to start, see tunnel.log' }
    Write-Host "Tunnel started: https://$TunnelHost (log: tunnel.log)"
  }
  'stop' {
    if (Test-Running) { Stop-Process -Id (Get-Content $PidFile) -Force; Write-Host 'Tunnel stopped.' }
    Remove-Item $PidFile -ErrorAction SilentlyContinue
  }
  'status' { if (Test-Running) { "running: https://$TunnelHost" } else { 'stopped' } }
}
