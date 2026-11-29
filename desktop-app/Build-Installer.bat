@echo off
cd /d "%~dp0"
where node >nul 2>nul
if errorlevel 1 (
  echo Node.js is not installed. Install the LTS version from https://nodejs.org then run this again.
  pause
  exit /b 1
)
call npm install
call npm run dist
if errorlevel 1 (echo Build failed & pause & exit /b 1)
echo.
echo Done. Your installer is in the dist folder: Blobby Setup (version).exe
start "" explorer dist
pause
