@echo off
rem Start relay (background, minimized) + Cloudflare Tunnel, then print the pairing QR. Windows.
rem Usage: scripts\start.bat [--no-qr]    Requires Node.js 22+ on Windows. WSL users: run this from Windows.
setlocal
pushd "%~dp0.." || exit /b 1
if "%PORT%"=="" set PORT=8788

where node >nul 2>nul || (echo Node.js not found. Run scripts\install.bat first. & popd & exit /b 1)
if not exist node_modules call npm install --omit=dev --no-audit --no-fund
if not exist .env node relay\token.mjs >nul

netstat -ano | findstr /R /C:":%PORT% .*LISTENING" >nul
if %errorlevel%==0 (
  echo Relay already running on port %PORT%.
) else (
  start "CTV relay" /min cmd /c "node relay\server.mjs >> relay.log 2>&1"
  timeout /t 2 /nobreak >nul
  echo Relay started, log: relay.log
)

rem Optional speech-to-text add-on (installed by whisper\setup.bat, which sets CTV_STT=1).
findstr /B /C:"CTV_STT=1" .env >nul 2>nul && (
  netstat -ano | findstr /R /C:":8789 .*LISTENING" >nul && (echo STT already running.) || (
    start "CTV stt" /min cmd /c "whisper\run.bat >> whisper.log 2>&1"
    echo STT starting ^(model load can take a minute^), log: whisper.log
  )
)

set TUNNEL_OK=
where cloudflared >nul 2>nul && findstr /B /C:"CTV_TUNNEL_HOSTNAME=" .env >nul 2>nul && set TUNNEL_OK=1
if defined TUNNEL_OK (
  powershell -NoProfile -ExecutionPolicy Bypass -File tunnel\tunnel.ps1 start
) else (
  echo Tunnel not set up - skipping. Run scripts\install.bat or tunnel\tunnel.ps1 setup.
)

if /I not "%~1"=="--no-qr" node relay\qr.mjs
popd
