@echo off
setlocal
REM Menjalankan Sistem Bantu Evaluasi Tumor Otak di browser (http://127.0.0.1:8000).
REM Pertama kali: memasang Python dan paket secara otomatis (butuh internet, sekali saja).
REM Bila Python belum ada di laptop, Python dipasang ke folder tools\ di dalam folder ini,
REM tanpa mengubah pengaturan Windows.
cd /d "%~dp0"
title Sistem Bantu Evaluasi Tumor Otak

set "VPY=.venv\Scripts\python.exe"
set "TANDA=.venv\terpasang.txt"
set "UV=%CD%\tools\uv\uv.exe"
set "UV_PYTHON_INSTALL_DIR=%CD%\tools\python"
set "UV_CACHE_DIR=%CD%\tools\cache"

if exist "%TANDA%" goto jalankan

echo.
echo  ============================================================
echo   Persiapan pertama kali. Butuh internet, sekitar 2-5 menit.
echo   Jangan tutup jendela ini.
echo  ============================================================
echo.
if exist .venv rmdir /s /q .venv

REM 1. Cari Python 3.10+ yang sudah terpasang
set "PYBASE="
py -3 -c "import sys; sys.exit(0 if sys.version_info >= (3, 10) else 1)" >nul 2>&1 && set "PYBASE=py -3"
if not defined PYBASE (
  python -c "import sys; sys.exit(0 if sys.version_info >= (3, 10) else 1)" >nul 2>&1 && set "PYBASE=python"
)

if defined PYBASE (
  echo [1/2] Python ditemukan. Membuat lingkungan aplikasi...
  %PYBASE% -m venv .venv
  if errorlevel 1 goto gagal
  echo [2/2] Memasang paket aplikasi...
  "%VPY%" -m pip install --disable-pip-version-check -q -r requirements.txt
  if errorlevel 1 goto gagal
  goto selesai_pasang
)

REM 2. Python belum ada: pasang otomatis lewat uv ke folder tools\
echo Python belum terpasang di laptop ini. Python akan dipasang otomatis
echo ke folder tools\ di dalam folder aplikasi ini.
echo.
if not exist "%UV%" (
  echo [1/3] Mengunduh pemasang uv...
  powershell -NoProfile -ExecutionPolicy Bypass -Command "$env:UV_INSTALL_DIR='%CD%\tools\uv'; $env:UV_NO_MODIFY_PATH='1'; irm https://astral.sh/uv/install.ps1 | iex"
  if not exist "%UV%" if exist "%CD%\tools\uv\bin\uv.exe" set "UV=%CD%\tools\uv\bin\uv.exe"
)
if not exist "%UV%" if exist "%CD%\tools\uv\bin\uv.exe" set "UV=%CD%\tools\uv\bin\uv.exe"
if not exist "%UV%" goto gagal
echo [2/3] Mengunduh Python 3.12 dan membuat lingkungan aplikasi...
"%UV%" venv .venv --python 3.12 --quiet
if errorlevel 1 goto gagal
echo [3/3] Memasang paket aplikasi...
"%UV%" pip install --python "%VPY%" --quiet -r requirements.txt
if errorlevel 1 goto gagal

:selesai_pasang
echo terpasang> "%TANDA%"
echo.
echo Persiapan selesai.

:jalankan
echo.
echo  Aplikasi berjalan di http://127.0.0.1:8000
echo  Browser akan terbuka sendiri. Bila tidak, buka alamat itu di browser.
echo  JANGAN tutup jendela ini selama aplikasi dipakai.
echo.
"%VPY%" -m evaltumor %*
pause
exit /b 0

:gagal
echo.
echo  ------------------------------------------------------------
echo   Persiapan gagal. Coba langkah berikut:
echo   1. Pastikan laptop tersambung ke internet, lalu klik run.bat lagi.
echo   2. Bila masih gagal, pasang Python dari https://www.python.org/downloads/
echo      dan centang "Add python.exe to PATH" saat memasang.
echo   3. Kirim tangkapan layar jendela ini ke tim.
echo  ------------------------------------------------------------
if exist .venv rmdir /s /q .venv
pause
exit /b 1
