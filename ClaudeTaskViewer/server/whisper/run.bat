@echo off
rem Runs the local STT service (started automatically by scripts\start.bat when CTV_STT=1).
setlocal
pushd "%~dp0" || exit /b 1
if not exist .venv\Scripts\python.exe (echo STT not installed. Run server\whisper\setup.bat & popd & exit /b 1)
rem pip-installed CUDA DLLs live inside the venv; put them on PATH for CTranslate2.
for /f "delims=" %%p in ('.venv\Scripts\python -c "import os,glob,nvidia; print(';'.join(glob.glob(os.path.join(list(nvidia.__path__)[0],'*','bin'))))" 2^>nul') do set "PATH=%%p;%PATH%"
.venv\Scripts\python stt_server.py
popd
