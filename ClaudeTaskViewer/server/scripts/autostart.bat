@echo off
rem Run start.bat automatically at every Windows login (Task Scheduler). Also for WSL users.
rem Usage: scripts\autostart.bat [install|uninstall]
setlocal
set TASK=ClaudeTaskViewer
if /I "%~1"=="uninstall" (
  schtasks /delete /tn %TASK% /f && echo Autostart removed.
  pause
  exit /b
)
schtasks /create /tn %TASK% /sc onlogon /rl limited /f /tr "cmd /c \"\"%~dp0start.bat\" --no-qr\"" || (echo [X] Could not register autostart. Read the message above. & pause & exit /b 1)
echo Autostart installed: relay starts at every login.
echo Remove with: scripts\autostart.bat uninstall
call "%~dp0start.bat"
