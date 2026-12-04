# Testing & Quality Assurance — Glass Notch v1.1.0

## 1. Automated Verification Summary

| Suite / Gate | Scope | Status | Notes |
| :--- | :--- | :--- | :--- |
| **TypeScript Strict Check** (`npm run typecheck`) | `src/**/*` (`strict: true`, `noImplicitAny`) | **PASSED** | 0 errors |
| **ESLint** (`npm run lint`) | `src/**/*.{ts,tsx}`, `@typescript-eslint/no-explicit-any: error` | **PASSED** | 0 errors, 0 warnings |
| **Vitest Unit & Component Suite** (`npm run test:run`) | 7 test files, 21 tests (`formatters`, `settings`, `IdlePillContent`, `LiveAlertContent`, `ExpandedIslandContent`, `NotchOrchestrator`, `SettingsView`) | **PASSED** | 21 / 21 passing |
| **Browser UI Preview Audit** (Chromium @ `1280×800`) | Idle External EQ, Expanded Controls 2×3 Grid, Expanded No-Media, Wi-Fi Alert, Settings Studio | **PASSED** | 0 console errors, 0 page exceptions; Tray & Stopwatch absent |
| **.NET 8 Release Build & Analyzers** | `GlassNotch.Host` + `GlassNotch.Tests` (`TreatWarningsAsErrors`, `AnalysisLevel=latest-recommended`) | **PASSED** | 0 errors, 0 warnings |
| **Packaging** (`scripts/build.ps1` + NSIS 3.11) | `dist/GlassNotch-Portable.exe` & `dist/GlassNotch-Setup.exe` | **PASSED** | `75.17 MB` portable, `68.62 MB` (`71,957,896` bytes) installer |
| **.NET xUnit Execution** (`dotnet test`) | 9 tests in `HostServicesTests.cs` | **BLOCKED on this host** | Blocked by Windows 11 Smart App Control (`0x800711C7`) loading unsigned `GlassNotch.Tests.dll` |
| **Live E2E Smoke & RAM/CPU Profiling** (`scripts/smoke-test.ps1`) | Cold start, live WebView2 HWND, RAM/CPU | **BLOCKED on this host** | Blocked by Windows 11 Smart App Control (`0x800711C7`) executing unsigned `GlassNotch.exe` / `GlassNotch-Portable.exe` |

### Why Native Execution Is Blocked on This Build Machine
- Registry check `HKLM:\SYSTEM\CurrentControlSet\Control\CI\Policy\VerifiedAndReputablePolicyState = 1` confirms **Windows 11 Smart App Control (SAC)** is enforced on this machine (`IsAdmin = False`, no trusted Authenticode certificate in `Cert:\CurrentUser\My`).
- SAC blocks executing newly compiled unsigned `.exe` and `.dll` binaries (`0x800711C7: An Application Control policy has blocked this file`).
- **Resolution:** Sign `dist/GlassNotch-Portable.exe` and `dist/GlassNotch-Setup.exe` with an Authenticode certificate using `.\scripts\sign.ps1` (or run on a Windows 10/11 test machine where Smart App Control is off / evaluation mode), then run `dotnet test` and `.\scripts\smoke-test.ps1`.

---

## 2. Automated Smoke Test & Profiling Procedure

Once signed (or run on a test host without Smart App Control blocking unsigned local builds):

```powershell
# 1. Run .NET xUnit unit tests (9 tests covering Settings, Clipboard, Geometry/DPI, Fullscreen heuristic, Media name parsing, WebView2 embedded resources)
$env:NUGET_PACKAGES = "$PWD\.nuget\packages"
dotnet test native\GlassNotch.Tests\GlassNotch.Tests.csproj -c Release --no-build

# 2. Run automated E2E smoke test + RAM/cold-start profiling (uses an isolated temp config dir)
powershell -ExecutionPolicy Bypass -File scripts\smoke-test.ps1 -ExePath dist\GlassNotch-Portable.exe
```

Expected targets to verify during profiling:
- **Cold start to config/window ready:** `< 1500 ms`
- **Idle RAM (Host + WebView2 `MemoryUsageTargetLevel.Low`):** `< 80 MB` target (log both `GlassNotch.exe` working set and associated `msedgewebview2.exe` delta)
- **Idle CPU:** `< 0.5%` average over 30s idle

---

## 3. Manual QA Checklist (Windows 10 & Windows 11)

### Media Integration (Windows SMTC)
- [ ] **Spotify Desktop:** Play/pause updates idle equalizer, track title, artist, and album art; Next/Prev/Play-Pause buttons and timeline seek bar respond without stealing focus from Spotify or other active windows.
- [ ] **YouTube in Chrome / Edge:** Video title, channel artist, thumbnail, and playback state sync cleanly; pausing video switches equalizer to rest state.
- [ ] **VLC Media Player:** Audio/video playback displays metadata (`VLC` source badge) and transport controls work.
- [ ] **No Media Active:** Graceful `"No Media Playing"` fallback renders in Expanded Overview with live clock/date and volume bar.

### Fullscreen Auto-Hide & Window Behavior
- [ ] **Fullscreen Game (Exclusive / Borderless):** Launch a fullscreen game or press `F11` in Chrome / YouTube Fullscreen; notch automatically hides within `~1s` and restores smoothly upon exit.
- [ ] **No Focus Stealing:** Click Play/Pause in the notch while typing in Notepad/VS Code; cursor focus remains inside Notepad/VS Code.
- [ ] **Click-Through Outside Pill:** With idle pill visible at top-center, click browser tabs and window titlebars immediately left/right/below the pill; clicks pass through cleanly.
- [ ] **Hotkey & Tray Icon:** Press `Ctrl+Alt+N` to toggle expansion; verify Tray Icon menu (`Toggle`, `Pause / Hide Notch`, `Settings...`, `Quit Glass Notch`).

### Hardware, DPI & Multi-Monitor Environments
- [ ] **100%, 125%, 150%, 200% DPI Scaling:** Verify crisp vector text, accurate top-center alignment, and accurate rounded click-through region (`SetWindowRgn`) at each scale factor.
- [ ] **Dual Monitors:** Switch target display in Settings (`Display Monitor` dropdown); verify notch relocates cleanly to selected monitor's top-center using that monitor's independent DPI.
- [ ] **Laptop on Battery vs. Desktop PC:**
  - Laptop: Shows battery % and charging bolt; plugging/unplugging AC triggers `"Charger Connected"` / `"On Battery Power"` live activity alert.
  - Desktop PC (no battery, external monitor without WMI brightness): Displays `"AC"` power indicator cleanly without `"0%"` errors, and Utilities tab gracefully states `"External display brightness unavailable"`.

### Live Activity Pop-Ups & System Quick Controls
- [ ] **Volume & Mute Keys:** Hardware volume keys trigger compact Volume alert pill with animated bar and percentage.
- [ ] **Brightness Keys (Laptop):** Display brightness change triggers compact amber Brightness alert pill.
- [ ] **Wi-Fi & Bluetooth Toggles (`Controls` tab & No-Media view):** Click Wi-Fi and Bluetooth pills to toggle Windows radios on/off via `Windows.Devices.Radios.Radio`; verify matching Windows state and `"Wi-Fi Enabled"` / `"Wi-Fi Disabled"` live alert.
- [ ] **Windows OS Dark/Light Toggle & Win Settings:** Click **OS Mode** to flip `AppsUseLightTheme` / `SystemUsesLightTheme` live; click **Win Settings** to launch `ms-settings:`.
- [ ] **Expand Transition & DWM Glass Check:** Repeatedly hover/click to expand & collapse over light/dark windows; verify zero white resize boxes, zero top-center DWM smear, and zero text overlap or wrapping.

### Appearance, Accessibility & Persistence
- [ ] **Dark / Light / Auto Theme on Light & Dark Wallpapers:** Verify legible contrast and native Acrylic blur (plus graceful fallback when Windows Transparency Effects are disabled).
- [ ] **Reduced Motion & Keyboard Navigation:** Enable `Reduced Motion` in Settings and navigate all Settings controls via `Tab` / `Space` / `Enter` / `Arrow` keys.
- [ ] **Settings Persistence & Launch at Startup:** Modify settings, restart app, confirm `%APPDATA%\GlassNotch\settings.json` persists; toggle `Launch at Windows Startup` and verify `HKCU\Software\Microsoft\Windows\CurrentVersion\Run\GlassNotch` updates cleanly.
