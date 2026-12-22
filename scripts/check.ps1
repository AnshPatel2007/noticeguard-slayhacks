$ErrorActionPreference = "Stop"

$root = Split-Path -Parent $PSScriptRoot
$backend = Join-Path $root "backend"
$frontend = Join-Path $root "frontend"
$python = Join-Path $backend ".venv\Scripts\python.exe"

function Invoke-Checked {
    param(
        [string]$Program,
        [string[]]$Arguments
    )

    Write-Host ""
    Write-Host "$Program $($Arguments -join ' ')" -ForegroundColor Cyan

    & $Program @Arguments

    if ($LASTEXITCODE -ne 0) {
        throw "Command failed with exit code $LASTEXITCODE"
    }
}

if (-not (Test-Path $python)) {
    throw "Backend virtual environment is missing."
}

Write-Host "NoticeGuard quality checks" -ForegroundColor Cyan

Push-Location $backend

try {
    Invoke-Checked $python @("-m", "pip", "check")
    Invoke-Checked $python @("-m", "ruff", "check", ".")
    Invoke-Checked $python @("-m", "ruff", "format", "--check", ".")
    Invoke-Checked $python @(
        "-m", "pytest", "--cov=app", "--cov-report=term-missing"
    )
}
finally {
    Pop-Location
}

Push-Location $frontend

try {
    Invoke-Checked "npm.cmd" @("run", "lint")
    Invoke-Checked "npm.cmd" @("run", "build")
    Invoke-Checked "npx.cmd" @("tsc", "--noEmit")
    Invoke-Checked "npm.cmd" @("run", "test:e2e")
}
finally {
    Pop-Location
}

# The rebuilt product for people who receive SNAP and Medicaid letters (web/). The engine's
# unit tests run before the build; the end-to-end tests run against the static export.
$web = Join-Path $root "web"

Push-Location $web

try {
    Invoke-Checked "npm.cmd" @("run", "lint")
    Invoke-Checked "npm.cmd" @("run", "test:unit")
    # The development letters must give zero harmful errors (the sealed sets are never run here).
    Invoke-Checked "npm.cmd" @("run", "eval:dev")
    Invoke-Checked "npm.cmd" @("run", "build")
    Invoke-Checked "npx.cmd" @("tsc", "--noEmit")
    Invoke-Checked "npm.cmd" @("run", "test:e2e")
}
finally {
    Pop-Location
}

Write-Host ""
Write-Host "ALL NOTICEGUARD QUALITY CHECKS PASSED" -ForegroundColor Green
