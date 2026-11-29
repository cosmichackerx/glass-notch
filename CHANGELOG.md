# Changelog

All notable changes to **Glass Notch** are documented in this file.

## [1.0.0] — 2026-11-29

### Added
- **Floating Dynamic Island UI (`src/`):**
  - 4-layer frosted Acrylic glass shell (`GlassSurface`) with noise texture, top specular highlight, adaptive dark/light contrast scrims, and Framer Motion spring morphing.
  - Compact Idle pill supporting live media miniature mode (artwork, title, animated 4-bar equalizer) and telemetry mode (tabular clock, tray badge, battery/AC, Wi-Fi).
  - Hover Peek affordance with inline Play/Pause quick button.
  - 3-tab Expanded Island (`Now Playing`, `Tray`, `Controls`) including seekable SMTC scrubber, native drag-and-drop file staging tray, Focus Timer / Stopwatch, and live Volume/Brightness sliders.
  - Compact Live Activity Pop-Ups for Volume/Mute, Brightness, Charger Plug/Unplug, Bluetooth Connect/Disconnect, and Quick Tray drops.
  - Accessible Settings UI (`Dark`/`Light`/`Auto`, Blur Intensity, Accent Presets + custom hex, Notch Size, Top Edge Offset, Monitor Selector, Fullscreen Auto-Hide, Expand Mode, Launch at Startup, Reduced Motion, Widget/Alert toggles).
  - Browser UI Preview Studio (`BrowserPreviewShell`) for rapid visual verification across dark and light wallpapers.
- **Native Windows 10/11 Host (`native/GlassNotch.Host/`):**
  - `.NET 8` + `Microsoft.Web.WebView2` host with non-activating `WS_EX_TOPMOST | WS_EX_TOOLWINDOW | WS_EX_NOACTIVATE` overlay, synchronized Win32 Acrylic backdrop, and dynamic `SetWindowRgn` click-through clipping.
  - Native Windows integrations: SMTC media (`GlobalSystemMediaTransportControlsSessionManager`), CoreAudio `IAudioEndpointVolume`, WMI `WmiMonitorBrightness`, `GetSystemPowerStatus` + `WM_POWERBROADCAST`, `wlanapi.dll` Wi-Fi status, Bluetooth `DeviceWatcher`, `SHQueryUserNotificationState` fullscreen auto-hide, Per-Monitor V2 DPI scaling, native Explorer `DoDragDrop`, global `Ctrl+Alt+N` hotkey, tray `NotifyIcon`, and atomic `%APPDATA%\GlassNotch\settings.json` persistence.
- **Testing, Icons & Packaging:**
  - 22 Vitest unit & component tests + TypeScript strict mode + ESLint strict rules.
  - 7 .NET 8 xUnit tests (`GlassNotch.Tests`) + Roslyn `latest-recommended` analyzers (`TreatWarningsAsErrors`).
  - Custom layered glass `.ico`, `.svg`, and `.png` app/tray icons.
  - Packaging scripts (`scripts/build.ps1`, `scripts/sign.ps1`, `scripts/smoke-test.ps1`, `installer/glass-notch.nsi`) generating `dist/GlassNotch-Portable.exe` and `dist/GlassNotch-Setup.exe`.
