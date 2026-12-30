# Changelog

All notable changes to **Glass Notch** are documented in this file.

## [1.3.0] — 2026-12-31

### Added
- **Music stage:** dancers on the taskbar by the clock while music plays: four flying dragons that breathe fire and eight anime heroes. **Match the song** picks one for you; **Random** brings singles, duos, combos or the whole team, changing with the song or when the beat shifts. Slow moves for calm music, jumps and air guitar for fast music, and group routines such as waves, solos and duels. They leave when the music stops, and step aside for notifications and quick settings. Off by default, in Settings > Music stage.
- **Clip styles:** List, Cards and Compact, switched from the Clips tab. The history scrolls and keeps 40 snippets instead of 12.

### Performance
- **About half the processor time and memory while music plays.** The equalizer, rim light and glass grain no longer redraw the whole island 60 times a second, and colour changes take fewer steps.
- When the PC is busy (over 80%), the visualizer runs at 30 frames a second and whole-screen bursts wait until it is free again.
- `scripts/build.ps1` works while Glass Notch is running.

### Changed
- **Controls** is one row of small round buttons. Wi-Fi and Bluetooth are hidden on a PC that does not have them.
- **Spectrum Skirt** bars now run all the way round the island, a full circle around the orb, with round ends.
- **Now Playing** without music is a clock; Wi-Fi, Bluetooth and the volume bar live in Controls.

## [1.2.0] — 2026-12-25

### Changed
- **Quick launch** lists the apps really installed on the PC, with their own icons, instead of a fixed set. Settings has search, add, remove and **Rescan**; earlier pins carry over. Icons are saved after the first scan, so later scans are quick.
- **Skyline burst** hangs from the top edge of the screen instead of rising over the taskbar, and is shorter.
- **README** with pictures, a mind map and flow charts.

### Added
- **Automatic releases:** GitHub Actions tests and builds every push, and publishes both exe files for each version tag.

## [1.1.0] — 2026-12-24

### Added
- **Island shapes**, including an orb, and a **Move island** tab with a joystick.
- **Music visualizer** around the island: five effects that can change by themselves, on a timer, per song or on the beat.
- **Big-beat burst** (off by default): the heaviest beats reach across the whole screen for about a second. Six styles, or a random one each time.
- **Display tuning:** adapts to the screen and the PC (true black on OLED, stronger light on limited-colour LCDs, wide-colour rim light, fewer frames on battery).
- **Charging card** with several scenes, rim light, idle readouts, quick launch and a Skip ad button.
- **Tabbed settings.**
- **Windows Radio & System Quick Settings (`Controls` tab + No-Media quick pills):** Native `Windows.Devices.Radios.Radio` toggles (`RadioService`) to turn **Wi-Fi** and **Bluetooth** radios on/off directly from Glass Notch, **Sound / Mute**, **Windows Light/Dark OS Mode** switcher (`AppsUseLightTheme` / `SystemUsesLightTheme` + `ImmersiveColorSet` broadcast), **Hover / Click-Only** Focus Guard toggle, **Screen Snip** (`ms-screenclip:`), and **Win Settings** shortcut (`ms-settings:`).
- **Wi-Fi Radio Live Activity Alert:** Compact pill feedback showing `"Wi-Fi Enabled"` / `"Wi-Fi Disabled"` when toggled.
- **Immersive External Equalizer Wings:** Compact media mode floats symmetrical glowing equalizer bars outside the left and right edges of the capsule (paired with Win32 `CombineRgn` OS click-through regions), configurable in Settings (`Outside Pill`, `Inside Pill`, or `Off`).
- **7-Theme Glass Studio:** Added `Aurora`, `Emerald`, `Velvet`, and assistive `Contrast` (`2px` high-contrast rim) alongside `Obsidian`, `Porcelain`, and `Windows Auto`, plus toggleable **Immersive Ambient Halo** and **Assistive Text Size (`Standard` / `Large`)**.
- **Slow Silky Motion Curves:** Slowed default Framer Motion spring transitions (`stiffness: 155, damping: 24, mass: 1.2`, `0.36s` duration) with user-selectable **Motion Speed** (`Slow`, `Balanced`, `Snappy`).
- **Live Clipboard History (`Clips`) & Scratchpad:** Native `WM_CLIPBOARDUPDATE` listener capturing recent text snippets for 1-click reuse plus persistent **Quick Scratchpad**.

### Changed
- Moved from .NET 8 to .NET 10.

### Removed
- **Quick Tray Removed:** Deleted the `Tray` tab, `TrayDragService`, `FilesDropped` drag-and-drop handlers, and `TrayDrop` alert toggle per user request.
- **Stopwatch & Timer Removed:** Removed timer/stopwatch per user request to keep focus on media, clipboard, and system quick controls.

### Fixed
- **Expansion Rendering Glitches Eliminated (`NotchForm.cs` & `NotchOrchestrator.tsx`):**
  - Replaced `Color.FromArgb(0, 0, 0, 0)` in `OnPaintBackground` with pure GDI `Color.Black` (`alpha = 0` mask under `DwmExtendFrameIntoClientArea(-1)`), eliminating the solid white rounded box behind the expanding pill.
  - Removed deprecated Windows 7 `DwmEnableBlurBehindWindow` calls (which caused stale blur smears above expanded tabs) and switched to transition-safe settled `ACCENT_ENABLE_ACRYLICBLURBEHIND`.
  - Switched `<AnimatePresence>` from `mode="popLayout"` to `mode="wait"` with fixed `targetWidth` and `whitespace-nowrap`, eliminating idle `"Expanding..."` overlap and two-line wrapping on `"Now Playing"`.
  - Fixed Framer Motion `borderRadius` initial-value console warning in `GlassSurface.tsx`.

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
