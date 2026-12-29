@echo off
REM proxyscrape-farm · install.cmd · Windows
REM Install semua dependency: python venv + requirements, playwright-core.
setlocal EnableDelayedExpansion
cd /d "%~dp0"
echo [install] proxyscrape-farm Windows setup

where python >nul 2>nul
if errorlevel 1 (
  echo [install] Python tidak ditemukan. Install dari https://www.python.org/downloads/ ^(centang "Add python.exe to PATH"^)
  exit /b 1
)
where node >nul 2>nul
if errorlevel 1 (
  echo [install] Node.js tidak ditemukan. Install dari https://nodejs.org/ ^(>= 20^)
  exit /b 1
)

if not exist "solver-cf\.venv\Scripts\python.exe" (
  echo [install] membuat virtualenv solver-cf\.venv ...
  python -m venv "solver-cf\.venv"
  if errorlevel 1 exit /b 1
)

set "PY=%~dp0solver-cf\.venv\Scripts\python.exe"
"%PY%" -c "import fastapi, uvicorn, curl_cffi" >nul 2>nul
if errorlevel 1 (
  echo [install] install python requirements ...
  "%PY%" -m pip install --disable-pip-version-check -q --upgrade pip
  "%PY%" -m pip install --disable-pip-version-check -q -r "solver-cf\requirements.txt"
  if errorlevel 1 exit /b 1
)

if not exist "solver-cf\node_modules\playwright-core" (
  echo [install] install playwright-core ...
  pushd "solver-cf"
  call npm install --no-audit --no-fund
  set "NPMERR=!errorlevel!"
  popd
  if not "!NPMERR!"=="0" exit /b 1
)

set "CHROME="
if exist "C:\Program Files\Google\Chrome\Application\chrome.exe" set "CHROME=C:\Program Files\Google\Chrome\Application\chrome.exe"
if not defined CHROME if exist "C:\Program Files (x86)\Google\Chrome\Application\chrome.exe" set "CHROME=C:\Program Files (x86)\Google\Chrome\Application\chrome.exe"
if not defined CHROME if exist "C:\Program Files (x86)\Microsoft\Edge\Application\msedge.exe" set "CHROME=C:\Program Files (x86)\Microsoft\Edge\Application\msedge.exe"
if not defined CHROME if exist "C:\Program Files\Microsoft\Edge\Application\msedge.exe" set "CHROME=C:\Program Files\Microsoft\Edge\Application\msedge.exe"
if defined CHROME (
  echo [install] chrome: !CHROME!
) else (
  echo [install] chrome tidak ditemukan. Set CHROME_PATH sebelum menjalankan solver.
)

echo [install] selesai. Jalankan: start-solver.cmd  lalu  farm.cmd --tempmail
endlocal
