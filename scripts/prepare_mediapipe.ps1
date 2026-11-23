# Dwell Eye v0.6.1: Install matching MediaPipe WASM and face-landmark model locally.
# Run the prepare_mediapipe.bat wrapper from the project root.
$ErrorActionPreference = 'Stop'
$root = Split-Path -Parent $PSScriptRoot
$packageWasm = Join-Path $root 'node_modules\@mediapipe\tasks-vision\wasm'
$targetRoot = Join-Path $root 'public\mediapipe'
$targetWasm = Join-Path $targetRoot 'wasm'
$modelFile = Join-Path $targetRoot 'face_landmarker.task'
$modelUrl = 'https://storage.googleapis.com/mediapipe-models/face_landmarker/face_landmarker/float16/1/face_landmarker.task'

Write-Host 'Dwell Eye: configuring local MediaPipe assets' -ForegroundColor Cyan
if (-not (Test-Path $packageWasm)) {
  throw 'Cannot find @mediapipe/tasks-vision. Run npm install inside the Dwell Eye project, then run this script again.'
}
New-Item -ItemType Directory -Force -Path $targetWasm | Out-Null
$files = @(Get-ChildItem -Path $packageWasm -File | Where-Object { $_.Extension -eq '.js' -or $_.Extension -eq '.wasm' })
if ($files.Count -lt 2) {throw 'MediaPipe WASM package appears incomplete. Reinstall npm dependencies.'}
foreach ($file in $files) {Copy-Item -LiteralPath $file.FullName -Destination (Join-Path $targetWasm $file.Name) -Force}
Write-Host "Copied $($files.Count) MediaPipe WASM resources locally." -ForegroundColor Green

if ((Test-Path $modelFile) -and ((Get-Item $modelFile).Length -gt 100000)) {
  Write-Host 'Face landmark model already installed.' -ForegroundColor Green
} else {
  Write-Host 'Downloading Google Face Landmarker model. Internet needed once (this may take a minute)...' -ForegroundColor Cyan
  try {
    [Net.ServicePointManager]::SecurityProtocol = [Net.SecurityProtocolType]::Tls12
    Invoke-WebRequest -Uri $modelUrl -OutFile $modelFile -UseBasicParsing -TimeoutSec 70
    if ((Get-Item $modelFile).Length -lt 100000) {throw 'Downloaded file is incomplete'}
    Write-Host 'Face landmark model downloaded successfully.' -ForegroundColor Green
  } catch {
    if (Test-Path $modelFile) {Remove-Item $modelFile -ErrorAction SilentlyContinue}
    Write-Host 'Automatic model download failed.' -ForegroundColor Yellow
    Write-Host 'Open the following URL in your browser, download face_landmarker.task and save it to:'
    Write-Host $modelUrl
    Write-Host $modelFile
    throw 'Download the model manually and rerun prepare_mediapipe.bat (or use the original online source if accessible).'
  }
}
Write-Host 'MediaPipe is ready for local loading. Restart run_frontend.bat and refresh Chrome (Ctrl+Shift+R).' -ForegroundColor Green
