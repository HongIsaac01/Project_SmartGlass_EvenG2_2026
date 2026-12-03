#!/usr/bin/env bash
# Optional add-on: installs local speech-to-text (Whisper large-v3-turbo). Linux.
# Creates server/whisper/.venv, installs faster-whisper, adds CUDA libs if an NVIDIA GPU is present,
# downloads the model (~1.6 GB) once, then enables STT in server/.env.
set -euo pipefail
cd "$(dirname "$0")"
PY="${PYTHON:-python3}"
command -v "$PY" >/dev/null || { echo "Python 3.9+ required (set PYTHON=...)" >&2; exit 1; }

"$PY" -m venv .venv
.venv/bin/pip install -q --upgrade pip
.venv/bin/pip install -q -r requirements.txt
if command -v nvidia-smi >/dev/null && nvidia-smi >/dev/null 2>&1; then
  echo "NVIDIA GPU found: installing CUDA runtime libraries..."
  .venv/bin/pip install -q nvidia-cublas-cu12 "nvidia-cudnn-cu12==9.*"
else
  echo "No NVIDIA GPU found: will run on CPU (slower)."
fi

echo "Downloading model (first time only)..."
.venv/bin/python -c "from faster_whisper import WhisperModel; WhisperModel('large-v3-turbo', device='cpu', compute_type='int8')"

ENV=../.env
touch "$ENV"
grep -q '^CTV_STT=' "$ENV" && sed -i 's/^CTV_STT=.*/CTV_STT=1/' "$ENV" || echo 'CTV_STT=1' >> "$ENV"
echo
echo "Speech-to-text installed. Restart the server (scripts/stop.sh && scripts/start.sh)."
