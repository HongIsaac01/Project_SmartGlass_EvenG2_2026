@echo off
rem One-time setup. Windows (also for WSL users - run it from Windows).
rem Installs Node.js LTS and cloudflared with winget if missing, server packages, tokens, then the Cloudflare Tunnel.
rem Usage: scripts\install.bat [hostname]      e.g. scripts\install.bat ctv.example.com
setlocal
pushd "%~dp0.." || exit /b 1

where winget >nul 2>nul || (
  echo winget not found. Install "App Installer" from the Microsoft Store, or install manually:
  echo   Node.js:     https://nodejs.org/en/download
  echo   cloudflared: https://developers.cloudflare.com/cloudflare-one/connections/connect-networks/downloads/
  popd & exit /b 1
)

echo == 1/4 Node.js
where node >nul 2>nul && (
  node -e "process.exit(+process.versions.node.split('.')[0] < 22)" && goto node_ok
)
winget install -e --id OpenJS.NodeJS.LTS --accept-source-agreements --accept-package-agreements || (popd & exit /b 1)
call :refresh_path
:node_ok
node -v || (echo Node.js not found after install. Open a new terminal and re-run. & popd & exit /b 1)

echo == 2/4 cloudflared
where cloudflared >nul 2>nul || (
  winget install -e --id Cloudflare.cloudflared --accept-source-agreements --accept-package-agreements || (popd & exit /b 1)
  call :refresh_path
)
cloudflared --version || (echo cloudflared not found after install. Open a new terminal and re-run. & popd & exit /b 1)

echo == 3/4 server packages + tokens
call npm install --omit=dev --no-audit --no-fund || (popd & exit /b 1)
node relay\token.mjs

echo == 4/4 Cloudflare Tunnel (a browser window opens once to log in)
powershell -NoProfile -ExecutionPolicy Bypass -File tunnel\tunnel.ps1 setup %1 || (popd & exit /b 1)

echo.
echo Setup done. Next:
echo   1. Start everything:     scripts\start.bat          (prints the pairing QR)
echo   2. Start at every login: scripts\autostart.bat install   (optional)
echo   3. Voice input:          whisper\setup.bat          (optional)
echo   4. Build the plugin with the tunnel URL above (see README: 4-4, step 5).
popd
exit /b 0

:refresh_path
rem winget updates PATH in the registry only; reload it into this window.
for /f "delims=" %%p in ('powershell -NoProfile -Command "[Environment]::GetEnvironmentVariable('Path','Machine') + ';' + [Environment]::GetEnvironmentVariable('Path','User')"') do set "PATH=%%p"
exit /b 0
