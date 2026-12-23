# Glass Notch

A lightweight, frosted-glass **"Dynamic Island"** utility for **Windows 10 & Windows 11**. It floats unobtrusively at the top-center of your screen, expands with silky spring physics on hover or click, exposes live Windows media controls, system telemetry, transient activity alerts, clipboard history, and one-click Wi-Fi / Bluetooth / OS theme toggles — all without stealing window focus or blocking clicks outside its rounded pill shape.

---

## Visual Showcase

| State | Preview |
| :--- | :--- |
| **Idle (Media Active)** | Compact pill flanked by glowing **External Equalizer Wings** outside the left & right edges, with album thumbnail, track title, and clock |
| **Idle (Telemetry)** | Tabular clock, battery/AC status, and Wi-Fi indicator |
| **Hover Peek** | Subtle expansion revealing artist info and inline Play/Pause affordance |
| **Expanded Media** | Full SMTC media card (album art, 1-click Copy Track button, progress scrubber, transport controls) + telemetry header, or No-Media card with quick Wi-Fi / Bluetooth / Snip pills |
| **Expanded Clips** | Live Windows Clipboard History (`WM_CLIPBOARDUPDATE`) with 1-click snippet reuse and clear/delete controls |
| **Expanded Controls** | 2×3 quick toggle grid (**Wi-Fi**, **Bluetooth**, **Sound**, **OS Dark/Light Mode**, **Hover/Click Guard**, **Screen Snip**), Volume/Brightness sliders, persistent **Quick Scratchpad**, and **Win Settings** shortcut |
| **Live Activity Alerts** | Transient animated pills for Volume/Mute, Brightness, Charger, Bluetooth, Wi-Fi toggles, and Clipboard copies |
| **7-Theme Glass Studio** | `Obsidian`, `Porcelain`, `Aurora`, `Emerald`, `Velvet`, assistive `Contrast` (`2px` high-rim), and `Windows Auto`, plus configurable Motion Speed (`Slow` / `Balanced` / `Snappy`) |

---

## Features

- **Frosted Glass Pill & Click-Through:** Native single-HWND Windows Acrylic blur (`DwmExtendFrameIntoClientArea(-1)` + settled `ACCENT_ENABLE_ACRYLICBLURBEHIND`) behind a transparent WebView2 overlay (`WS_EX_TOPMOST | WS_EX_TOOLWINDOW | WS_EX_NOACTIVATE`) clipped via `SetWindowRgn` so surrounding screen pixels stay 100% click-through without resize artifacts.
- **Windows Media Controls (SMTC):** Real-time integration with Spotify, Chrome/Edge YouTube, VLC, Apple Music, and Windows Media Player — including artwork, playback status, seeking, and next/previous transport.
- **One-Click System Toggles:** Turn **Windows Wi-Fi** and **Bluetooth** radios on/off directly via `Windows.Devices.Radios.Radio`, toggle **Windows Light/Dark OS Mode**, mute audio, switch Hover/Click expansion mode, launch **Screen Snip**, or jump straight to Windows Settings (`ms-settings:`).
- **Live Activity Pop-Ups:** Non-intrusive transient alerts for Master Volume/Mute (CoreAudio), Display Brightness (WMI), Charger Plug/Unplug (`WM_POWERBROADCAST`), Wi-Fi radio toggles, Bluetooth state/device changes, and Clipboard copies.
- **Immersive External Equalizer & 7-Theme Studio:** Symmetrical animated equalizer wings float outside the compact pill during playback (with `CombineRgn` click-through), paired with 7 glass themes (`Obsidian`, `Porcelain`, `Aurora`, `Emerald`, `Velvet`, `Contrast`, `Windows Auto`), toggleable **Immersive Ambient Halo**, and configurable **Motion Speed** (`Slow` default, `Balanced`, `Snappy`).
- **Live Clipboard History (`Clips`) & Scratchpad:** Real-time `WM_CLIPBOARDUPDATE` text snippet capture plus an auto-saved **Quick Scratchpad**.
- **Fullscreen Auto-Hide:** Automatically detects exclusive and borderless fullscreen apps/games (`SHQueryUserNotificationState` + monitor coverage heuristic) and conceals the notch until you return to desktop.
- **Multi-Monitor & High-DPI Aware:** Per-Monitor V2 DPI scaling (`100%–200%+`) with monitor selection in Settings.
- **Mica Settings Window & System Tray:** Theme (`Dark`/`Light`/`Auto`/`Aurora`/`Emerald`/`Velvet`/`Contrast`), blur intensity, accent color presets + custom hex, notch size, vertical offset, widget & alert toggles, Reduced Motion accessibility mode, and Launch at Startup.

---

## Installation

### Option 1: Windows Installer
1. Download `dist/GlassNotch-Setup.exe`.
2. Run the installer (installs to `%LOCALAPPDATA%\Programs\GlassNotch` with Start Menu / Desktop shortcuts and clean uninstaller).

### Option 2: Portable Single-File Executable
1. Download `dist/GlassNotch-Portable.exe`.
2. Run directly from any folder — no installation required.

> **Prerequisite:** Windows 10 (19041+) or Windows 11 with **Microsoft Edge WebView2 Runtime** (preinstalled on Windows 11 and most Windows 10 systems).  
> **Code Signing / Smart App Control:** Unsigned local builds require signing with an Authenticode certificate via `scripts\sign.ps1` if Windows 11 Smart App Control is enabled.

---

## Keyboard Shortcuts & Tray Controls

| Shortcut / Action | Behavior |
| :--- | :--- |
| **`Ctrl + Alt + N`** | Global hotkey to expand/collapse Glass Notch |
| **Left-Click Tray Icon** | Toggle Glass Notch expansion |
| **Right-Click Tray Icon** | Open menu (`Toggle Notch`, `Pause / Hide Notch`, `Settings...`, `Quit Glass Notch`) |

Settings are persisted atomically as JSON at `%APPDATA%\GlassNotch\settings.json`.

---

## Architecture & Build from Source

- **Frontend (`src/`):** React 19, TypeScript (`strict: true`), Vite, Tailwind CSS, Framer Motion, Vitest + React Testing Library.
- **Native Host (`native/GlassNotch.Host/`):** .NET 10 (`net10.0-windows10.0.19041.0`) WinForms + Win32/DWM/WinRT + `Microsoft.Web.WebView2`, serving built UI assets over `https://app.glassnotch.local/` with embedded single-file resource fallback.

### Prerequisites
- Node.js `20+`
- `.NET 10 SDK` (`net10.0-windows10.0.19041.0`)
- Optional for installer packaging: NSIS 3.x (`makensis.exe` on `PATH` or at `.tools\nsis\makensis.exe`)

### Commands

```powershell
# 1. Install frontend dependencies
npm install

# 2. Run UI Browser Preview Studio (interactive mock environment on http://localhost:5173)
npm run dev

# 3. Run strict TypeScript check, ESLint, and Vitest unit/component tests
npm run typecheck
npm run lint
npm run test:run

# 4. Build & test native .NET 10 backend
$env:NUGET_PACKAGES = "$PWD\.nuget\packages"
dotnet test native\GlassNotch.Tests\GlassNotch.Tests.csproj -c Release

# 5. Build Portable EXE & NSIS Installer into dist\
powershell -ExecutionPolicy Bypass -File scripts\build.ps1
```

---

## Known Limitations (v1.1.0)
- **External Monitor Brightness:** Desktop monitors connected via HDMI/DisplayPort without WMI `WmiMonitorBrightness` support display `"External display brightness unavailable"` gracefully instead of DDC/CI control.
- **Windows 10 Mica:** Windows 10 does not expose Windows 11 `DWMWA_SYSTEMBACKDROP_TYPE` Mica; Settings automatically degrades to Windows 10 Acrylic/solid backdrop.
- **Unsigned Binaries & Smart App Control:** Distributing broadly on Windows 11 systems with Smart App Control enforced requires signing `GlassNotch-Portable.exe` and `GlassNotch-Setup.exe` via `scripts\sign.ps1`.

---

## License
[MIT](LICENSE)
