@echo off
setlocal
cd /d "%~dp0"
REM Install if React, MediaPipe, or Vite is missing (important after replacing an older project ZIP).
if not exist "node_modules\react" goto install
if not exist "node_modules\@mediapipe\tasks-vision" goto install
if not exist "node_modules\.bin\vite.cmd" goto install
goto launch
:install
echo Installing Dwell Eye frontend dependencies...
call npm install
if errorlevel 1 (
  echo Dependency installation failed. Check your npm error above.
  pause
  exit /b 1
)
:launch
echo Starting Dwell Eye at http://127.0.0.1:5173/#home
echo Home appears first. Choose Eye-Gaze Typing for the full-page mode selector.
call npm run dev
pause
