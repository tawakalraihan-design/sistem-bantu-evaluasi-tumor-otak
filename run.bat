@echo off
REM Jalankan aplikasi di Windows. Pertama kali: membuat virtual environment dan memasang paket.
cd /d "%~dp0"
if not exist .venv (
  echo Membuat virtual environment...
  py -3 -m venv .venv || python -m venv .venv
  call .venv\Scripts\activate.bat
  python -m pip install --upgrade pip
  pip install -r requirements.txt
) else (
  call .venv\Scripts\activate.bat
)
python -m evaltumor %*
pause
