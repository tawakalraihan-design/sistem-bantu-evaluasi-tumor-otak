#!/usr/bin/env bash
# Jalankan aplikasi di macOS/Linux. Pertama kali: membuat virtual environment dan memasang paket.
set -e
cd "$(dirname "$0")"
if [ ! -d .venv ]; then
  python3 -m venv .venv
  . .venv/bin/activate
  pip install --upgrade pip
  pip install -r requirements.txt
else
  . .venv/bin/activate
fi
python -m evaltumor "$@"
