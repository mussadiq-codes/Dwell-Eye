@echo off
setlocal
cd /d "%~dp0"
echo Dwell Eye: Preparing local MediaPipe face-tracking files...
if not exist "node_modules\@mediapipe\tasks-vision\wasm" (
    echo Installing frontend dependencies first...
    call npm install
    if errorlevel 1 (
       echo npm install failed. Check your internet and Node.js installation.
       pause
       exit /b 1
    )
)
powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0scripts\prepare_mediapipe.ps1"
if errorlevel 1 (
   echo MediaPipe setup was not completed. See the instructions above.
   pause
   exit /b 1
)
echo Local MediaPipe setup complete.
pause
