<#
.SYNOPSIS
  Authenticode signing helper for Glass Notch release binaries and NSIS installer.
.EXAMPLE
  .\scripts\sign.ps1 -Thumbprint "<CERT_THUMBPRINT>"
  .\scripts\sign.ps1 -PfxPath "C:\certs\codesign.pfx" -Password $env:CODESIGN_PASS
#>
param(
  [string]$Thumbprint,
  [string]$PfxPath,
  [string]$Password,
  [string]$TimestampUrl = "http://timestamp.digicert.com"
)

$ErrorActionPreference = "Stop"
$root = Split-Path -Parent $PSScriptRoot
$targets = @(
  (Join-Path $root "dist\GlassNotch-Portable.exe"),
  (Join-Path $root "dist\GlassNotch-Setup.exe")
) | Where-Object { Test-Path $_ }

if ($targets.Count -eq 0) {
  throw "No binaries found in dist\. Run .\scripts\build.ps1 first."
}

$signtool = Get-Command signtool.exe -ErrorAction SilentlyContinue | Select-Object -ExpandProperty Source
if (-not $signtool) {
  $kitBins = Get-ChildItem "C:\Program Files (x86)\Windows Kits\10\bin\*\x64\signtool.exe" -ErrorAction SilentlyContinue | Sort-Object FullName -Descending
  $signtool = $kitBins | Select-Object -First 1 -ExpandProperty FullName
}

if (-not $signtool) {
  throw "signtool.exe not found. Install Windows 10/11 SDK Signing Tools to sign release artifacts."
}

foreach ($file in $targets) {
  Write-Host "Signing $file ..."
  if ($PfxPath) {
    & $signtool sign /fd SHA256 /tr $TimestampUrl /td SHA256 /f $PfxPath /p $Password $file
  } elseif ($Thumbprint) {
    & $signtool sign /fd SHA256 /tr $TimestampUrl /td SHA256 /sha1 $Thumbprint $file
  } else {
    & $signtool sign /fd SHA256 /tr $TimestampUrl /td SHA256 /a $file
  }
  if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }
}
Write-Host "All release artifacts signed successfully."
