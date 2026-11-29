param(
  [switch]$SkipInstaller
)

$ErrorActionPreference = "Stop"
$root = Split-Path -Parent $PSScriptRoot
Set-Location $root

$env:NUGET_PACKAGES = Join-Path $root ".nuget\packages"

$dotnetCmd = Get-Command dotnet -ErrorAction SilentlyContinue
$dotnet = if ($dotnetCmd) {
  $dotnetCmd.Source
} elseif (Test-Path "C:\Program Files\Unity\Hub\Editor\6000.6.8f1\Editor\Data\DotNetSdk\dotnet.exe") {
  "C:\Program Files\Unity\Hub\Editor\6000.6.8f1\Editor\Data\DotNetSdk\dotnet.exe"
} else {
  throw ".NET 8 SDK (dotnet) was not found."
}

Write-Host "==> 1/4 Building React frontend (dist-ui)..."
npm run build
if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }

Write-Host "==> 2/4 Building .NET 8 host (Release)..."
& $dotnet build "native\GlassNotch.Host\GlassNotch.Host.csproj" -c Release --nologo
if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }

Write-Host "==> 3/4 Publishing self-contained Portable EXE..."
$portableDir = Join-Path $root "dist\portable"
New-Item -ItemType Directory -Force -Path $portableDir | Out-Null
& $dotnet publish "native\GlassNotch.Host\GlassNotch.Host.csproj" `
  -c Release `
  -r win-x64 `
  --self-contained true `
  -p:PublishSingleFile=true `
  -p:IncludeNativeLibrariesForSelfExtract=true `
  -p:EnableCompressionInSingleFile=true `
  -o $portableDir `
  --nologo
if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }

$portableExe = Join-Path $root "dist\GlassNotch-Portable.exe"
Copy-Item (Join-Path $portableDir "GlassNotch.exe") $portableExe -Force
Write-Host "Portable EXE created: $portableExe ($([math]::Round((Get-Item $portableExe).Length / 1MB, 2)) MB)"

if (-not $SkipInstaller) {
  $makensis = Get-Command makensis.exe -ErrorAction SilentlyContinue | Select-Object -ExpandProperty Source
  if (-not $makensis) {
    $localMakeNsis = Join-Path $root ".tools\nsis\makensis.exe"
    if (Test-Path $localMakeNsis) { $makensis = $localMakeNsis }
  }

  if ($makensis) {
    Write-Host "==> 4/4 Building NSIS installer..."
    & $makensis (Join-Path $root "installer\glass-notch.nsi")
    if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }
    Write-Host "Installer created: $(Join-Path $root 'dist\GlassNotch-Setup.exe')"
  } else {
    Write-Warning "makensis.exe not found locally; skipped NSIS installer compilation."
  }
}
