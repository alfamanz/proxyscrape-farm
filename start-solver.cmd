@echo off
REM proxyscrape-farm · start-solver.cmd · Windows
REM Jalankan solver Turnstile (solver-cf) di http://127.0.0.1:8123
setlocal
cd /d "%~dp0"

if not exist "solver-cf\.venv\Scripts\python.exe" (
  echo [solver] dependency belum ada, menjalankan install.cmd ...
  call "%~dp0install.cmd"
  if errorlevel 1 exit /b 1
)

if not defined CHROME_PATH (
  if exist "C:\Program Files\Google\Chrome\Application\chrome.exe" set "CHROME_PATH=C:\Program Files\Google\Chrome\Application\chrome.exe"
)
if not defined CHROME_PATH (
  if exist "C:\Program Files (x86)\Google\Chrome\Application\chrome.exe" set "CHROME_PATH=C:\Program Files (x86)\Google\Chrome\Application\chrome.exe"
)
if not defined CHROME_PATH (
  if exist "C:\Program Files (x86)\Microsoft\Edge\Application\msedge.exe" set "CHROME_PATH=C:\Program Files (x86)\Microsoft\Edge\Application\msedge.exe"
)

call "%~dp0solver-cf\start.cmd"
