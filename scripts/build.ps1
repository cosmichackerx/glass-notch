param(
  [switch]$SkipInstaller
)

$ErrorActionPreference = "Stop"
$root = Split-Path -Parent $PSScriptRoot
Set-Location $root

$nugetDir = Join-Path $root ".nuget\packages"
$env:NUGET_PACKAGES = $nugetDir

# Prefer the project's own .NET 10 SDK (.dotnet), then one on PATH
$localDotnet = Join-Path $root ".dotnet\dotnet.exe"
$dotnetCmd = Get-Command dotnet -ErrorAction SilentlyContinue
$dotnet = if (Test-Path $localDotnet) {
  $localDotnet
} elseif ($dotnetCmd) {
  $dotnetCmd.Source
} else {
  throw ".NET 10 SDK (dotnet) was not found."
}

$hasOfflineCache = (Test-Path (Join-Path $nugetDir "microsoft.web.webview2\1.0.4370.26")) `
  -and (Test-Path (Join-Path $nugetDir "microsoft.windowsdesktop.app.runtime.win-x64\10.0.16"))

Write-Host "==> 1/4 Building React frontend (dist-ui)..."
npm run build
if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }

Write-Host "==> 2/4 Building .NET 10 host (Release)..."
if ($hasOfflineCache) {
  & $dotnet restore "native\GlassNotch.Host\GlassNotch.Host.csproj" --source $nugetDir --nologo
  if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }
  & $dotnet build "native\GlassNotch.Host\GlassNotch.Host.csproj" -c Release --no-restore --nologo
} else {
  & $dotnet build "native\GlassNotch.Host\GlassNotch.Host.csproj" -c Release --nologo
}
if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }

Write-Host "==> 3/4 Publishing self-contained Portable EXE..."
# A folder of its own: the app in dist\portable may be running, and Windows locks running programs
$publishDir = Join-Path $root "dist\publish"
New-Item -ItemType Directory -Force -Path $publishDir | Out-Null
if ($hasOfflineCache) {
  & $dotnet restore "native\GlassNotch.Host\GlassNotch.Host.csproj" -r win-x64 --source $nugetDir --nologo
  if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }
}
$publishArgs = @(
  "publish", "native\GlassNotch.Host\GlassNotch.Host.csproj",
  "-c", "Release",
  "-r", "win-x64",
  "--self-contained", "true",
  "-p:PublishSingleFile=true",
  "-p:IncludeNativeLibrariesForSelfExtract=true",
  "-p:EnableCompressionInSingleFile=true",
  "-o", $publishDir,
  "--nologo"
)
if ($hasOfflineCache) { $publishArgs += "--no-restore" }
& $dotnet @publishArgs
if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }

$portableExe = Join-Path $root "dist\GlassNotch-Portable.exe"
Copy-Item (Join-Path $publishDir "GlassNotch.exe") $portableExe -Force
$portableDir = Join-Path $root "dist\portable"
New-Item -ItemType Directory -Force -Path $portableDir | Out-Null
try {
  Copy-Item (Join-Path $publishDir "GlassNotch.exe") $portableDir -Force
} catch {
  Write-Warning "dist\portable\GlassNotch.exe is running and was not replaced. Quit it and copy dist\GlassNotch-Portable.exe over it."
}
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
