# -SealedDiagnostic lets /nano-check load the sealed corpus v2 notices (local use only).
param([switch]$SealedDiagnostic)

$ErrorActionPreference = "Stop"
if ($SealedDiagnostic) { $env:NOTICEGUARD_SEALED_DIAGNOSTIC = "1" }

$root = Split-Path -Parent $PSScriptRoot
$backend = Join-Path $root "backend"
$frontend = Join-Path $root "frontend"
$python = Join-Path $backend ".venv\Scripts\python.exe"

if (-not (Test-Path $python)) {
    throw "Backend virtual environment is missing."
}

if (-not (Test-Path (Join-Path $frontend "node_modules"))) {
    throw "Frontend dependencies are missing. Run npm ci."
}

$null = Get-Command npm.cmd -ErrorAction Stop

$occupied = Get-NetTCPConnection `
    -LocalPort 3000,8000 `
    -State Listen `
    -ErrorAction SilentlyContinue

if ($occupied) {
    $occupied | Format-Table LocalAddress, LocalPort, OwningProcess
    throw "A required port is already occupied."
}

Write-Host "Starting NoticeGuard..." -ForegroundColor Cyan

Start-Process -FilePath "powershell.exe" `
    -WorkingDirectory $backend `
    -ArgumentList @(
        "-NoProfile",
        "-NoExit",
        "-Command",
        '$Host.UI.RawUI.WindowTitle = "NoticeGuard Backend"; .\.venv\Scripts\python.exe -m uvicorn app.main:app --reload --host 127.0.0.1 --port 8000'
    )

Start-Process -FilePath "powershell.exe" `
    -WorkingDirectory $frontend `
    -ArgumentList @(
        "-NoProfile",
        "-NoExit",
        "-Command",
        '$Host.UI.RawUI.WindowTitle = "NoticeGuard Frontend"; npm run dev -- --hostname 127.0.0.1 --port 3000'
    )

Write-Host ""
Write-Host "Development servers launched." -ForegroundColor Green
Write-Host "Frontend: http://127.0.0.1:3000"
Write-Host "Backend:  http://127.0.0.1:8000"
Write-Host "API docs: http://127.0.0.1:8000/docs"
Write-Host ""
Write-Host "Wait for both servers to finish starting."
Write-Host "Use Ctrl+C in each server window to stop it."
