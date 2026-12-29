@echo off
REM proxyscrape-farm · farm.cmd · Windows
REM Wrapper untuk farm.js, contoh: farm.cmd --tempmail --limit 2
setlocal
cd /d "%~dp0"
where node >nul 2>nul
if errorlevel 1 (
  echo [farm] Node.js tidak ditemukan. Jalankan install.cmd dulu.
  exit /b 1
)
node farm.js %*
