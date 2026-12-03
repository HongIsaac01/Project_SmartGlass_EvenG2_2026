@echo off
rem Optional add-on: installs local speech-to-text (Whisper large-v3-turbo). Windows (also for WSL users).
rem Creates server\whisper\.venv, installs faster-whisper, adds CUDA libs if an NVIDIA GPU is present,
rem downloads the model (~1.6 GB) once, then enables STT in server\.env.
setlocal
pushd "%~dp0" || exit /b 1
where py >nul 2>nul && (set PY=py -3) || (set PY=python)
%PY% -m venv .venv || (echo Python 3.9+ required: https://www.python.org/downloads/ & popd & exit /b 1)
.venv\Scripts\python -m pip install -q --upgrade pip
.venv\Scripts\pip install -q -r requirements.txt || (popd & exit /b 1)
where nvidia-smi >nul 2>nul && (
  echo NVIDIA GPU found: installing CUDA runtime libraries...
  .venv\Scripts\pip install -q nvidia-cublas-cu12 "nvidia-cudnn-cu12==9.*"
) || echo No NVIDIA GPU found: will run on CPU ^(slower^).
echo Downloading model (first time only)...
.venv\Scripts\python -c "from faster_whisper import WhisperModel; WhisperModel('large-v3-turbo', device='cpu', compute_type='int8')" || (popd & exit /b 1)
findstr /B /C:"CTV_STT=" ..\.env >nul 2>nul || echo CTV_STT=1>> ..\.env
echo.
echo Speech-to-text installed. Restart the server (scripts\stop.bat then scripts\start.bat).
popd
