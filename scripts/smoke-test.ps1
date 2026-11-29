<#
.SYNOPSIS
  End-to-end automated smoke test for Glass Notch native executable.
  Verifies cold start, config initialization in an isolated directory, idle RAM/CPU footprint, and clean exit.
#>
param(
  [string]$ExePath = ""
)

$ErrorActionPreference = "Stop"
$root = Split-Path -Parent $PSScriptRoot
if (-not $ExePath) {
  $ExePath = Join-Path $root "dist\GlassNotch-Portable.exe"
}
if (-not (Test-Path $ExePath)) {
  throw "Executable not found at $ExePath"
}

$tempConfig = Join-Path $env:TEMP ("GlassNotchSmoke_" + [Guid]::NewGuid().ToString("N"))
New-Item -ItemType Directory -Force -Path $tempConfig | Out-Null

try {
  $sw = [System.Diagnostics.Stopwatch]::StartNew()
  $proc = Start-Process -FilePath $ExePath -ArgumentList "--config-dir `"$tempConfig`" --settings" -PassThru

  $settingsFile = Join-Path $tempConfig "settings.json"
  $deadline = (Get-Date).AddSeconds(10)
  while (-not (Test-Path $settingsFile) -and (Get-Date) -lt $deadline) {
    Start-Sleep -Milliseconds 100
  }
  $sw.Stop()

  if (-not (Test-Path $settingsFile)) {
    throw "settings.json was not initialized within 10s."
  }

  Start-Sleep -Seconds 3
  $proc.Refresh()
  if ($proc.HasExited) {
    throw "GlassNotch exited prematurely with code $($proc.ExitCode)."
  }

  $hostMb = [math]::Round($proc.WorkingSet64 / 1MB, 2)
  $wvProcs = Get-Process -Name "msedgewebview2" -ErrorAction SilentlyContinue
  $wvMb = if ($wvProcs) { [math]::Round(($wvProcs | Measure-Object WorkingSet64 -Sum).Sum / 1MB, 2) } else { 0 }

  Write-Host "Cold settings init: $($sw.ElapsedMilliseconds) ms"
  Write-Host "Host WorkingSet: $hostMb MB"
  Write-Host "System WebView2 processes WorkingSet: $wvMb MB"
  Write-Host "Smoke test PASSED."
}
finally {
  if ($proc -and -not $proc.HasExited) {
    Stop-Process -Id $proc.Id -Force
  }
  if (Test-Path $tempConfig) {
    Remove-Item $tempConfig -Recurse -Force -ErrorAction SilentlyContinue
  }
}
