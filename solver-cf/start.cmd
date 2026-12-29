@echo off
REM solver-cf launcher for Windows (env yang sudah diset dari luar tetap dipakai)
setlocal
cd /d "%~dp0"

if not defined CHROME_PATH set "CHROME_PATH=C:\Program Files\Google\Chrome\Application\chrome.exe"
if not exist "%CHROME_PATH%" (
  if exist "C:\Program Files (x86)\Google\Chrome\Application\chrome.exe" set "CHROME_PATH=C:\Program Files (x86)\Google\Chrome\Application\chrome.exe"
)

REM Windows chrome.exe tidak mencetak --version, jadi deteksi dari metadata file.
if not defined CHROME_VERSION (
  for /f "delims=" %%v in ('powershell -NoProfile -Command "(Get-Item '%CHROME_PATH%').VersionInfo.ProductVersion" 2^>nul') do set "CHROME_VERSION=%%v"
)
if defined CHROME_VERSION (
  for /f "tokens=1 delims=." %%m in ("%CHROME_VERSION%") do set "CHROME_VERSION=%%m"
)
if not defined CHROME_VERSION set "CHROME_VERSION=159"

if not defined UA_PLATFORM set "UA_PLATFORM=Windows NT 10.0; Win64; x64"
if not defined PLAYWRIGHT_CORE_PATH set "PLAYWRIGHT_CORE_PATH=%~dp0node_modules\playwright-core"
if not defined WORKER_PROFILE set "WORKER_PROFILE=%~dp0..\data\chrome-profile"
if not defined WORKER_HEADLESS set "WORKER_HEADLESS=1"
if not defined MAX_CONCURRENCY set "MAX_CONCURRENCY=1"
if not defined SOLVER_ALLOW_UNAUTHENTICATED set "SOLVER_ALLOW_UNAUTHENTICATED=1"
if not defined PORT set "PORT=8123"
if not defined HOST set "HOST=127.0.0.1"

"%~dp0.venv\Scripts\python.exe" -m uvicorn app.main:app --host %HOST% --port %PORT% --log-level info
