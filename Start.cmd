@echo off
setlocal
cd /d "%~dp0"
where node.exe >nul 2>nul || (
  echo Node.js 20+ is required. Install it from https://nodejs.org/ and reopen Start.cmd.
  pause
  exit /b 1
)
node server.mjs --open
if errorlevel 1 pause
