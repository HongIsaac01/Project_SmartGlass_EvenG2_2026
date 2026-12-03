@echo off
rem Optional add-on: installs local speech-to-text (Whisper large-v3-turbo). Windows (also for WSL users).
rem Creates server\whisper\.venv, installs faster-whisper, adds CUDA libs if an NVIDIA GPU is present,
rem downloads the model (~1.6 GB) once, then enables STT in server\.env.
setlocal
pushd "%~dp0" || exit /b 1
call :find_py && goto py_ok
echo Installing Python 3.12...
where winget >nul 2>nul || (echo winget not found. Install Python 3.9+ from https://www.python.org/downloads/ and re-run. & goto fail)
winget install --source winget -e --id Python.Python.3.12 --scope user --accept-source-agreements --accept-package-agreements
rem winget updates PATH in the registry only; reload it into this window.
for /f "delims=" %%p in ('powershell -NoProfile -Command "[Environment]::GetEnvironmentVariable('Path','Machine') + ';' + [Environment]::GetEnvironmentVariable('Path','User')"') do set "PATH=%%p"
call :find_py || (echo Python not found after install. Open a new terminal and re-run. & goto fail)
:py_ok
%PY% -m venv .venv || goto fail
.venv\Scripts\python -m pip install -q --upgrade pip
.venv\Scripts\pip install -q -r requirements.txt || goto fail
where nvidia-smi >nul 2>nul && (
  echo NVIDIA GPU found: installing CUDA runtime libraries...
  .venv\Scripts\pip install -q nvidia-cublas-cu12 "nvidia-cudnn-cu12==9.*"
) || echo No NVIDIA GPU found: will run on CPU ^(slower^).
echo Downloading model (first time only)...
.venv\Scripts\python -c "from faster_whisper import WhisperModel; WhisperModel('large-v3-turbo', device='cpu', compute_type='int8')" || goto fail
powershell -NoProfile -Command "$f='..\.env'; $l=@(if (Test-Path $f) { Get-Content $f | Where-Object { $_ -notmatch '^CTV_STT=' } }); Set-Content $f ($l + 'CTV_STT=1')"
echo.
echo Speech-to-text installed. Restart the server (scripts\stop.bat then scripts\start.bat).
popd
pause
exit /b 0

:fail
echo.
echo [X] Setup stopped. Read the message above, fix it, and run this file again.
popd
pause
exit /b 1

:find_py
rem The "python" Store alias exists but fails, so test that it actually runs 3.9+.
set PY=py -3
%PY% -c "import sys; sys.exit(sys.version_info < (3, 9))" >nul 2>nul && exit /b 0
set PY=python
%PY% -c "import sys; sys.exit(sys.version_info < (3, 9))" >nul 2>nul && exit /b 0
exit /b 1
