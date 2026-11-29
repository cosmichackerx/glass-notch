# Research — Glass Notch

**Date:** 2026-11-29  
**Goal:** Benchmark existing Dynamic Island / Notch utilities, synthesize Microsoft Windows 11 Fluent Acrylic/Mica guidelines, and select the optimal architecture for **Glass Notch** on Windows 10/11.

---

## 1. Reference Products & UX Benchmarks

### Apple Dynamic Island (iOS)
- **Geometry & Proportions:** Idle capsule sits ~`125 pt × 37 pt` (`18.5 pt` pill radius); compact active pill stretches horizontally (`~201 pt × 37 pt`); expanded island scales smoothly to `~371–408 pt × 130–144 pt` with `44 pt` outer corner radius and `20 pt` inner padding.
- **Physics & Motion:** Uses continuous, interruptible spring curves rather than fixed cubic-bezier durations. Sweet-spot parameters are `response: 0.28–0.35s` and `dampingFraction: 0.72–0.82` (Framer Motion equivalent: `stiffness: 360–420`, `damping: 28–34`, `mass: 0.85–1.0`).
- **Visual Craft:** Elements inside the island never pop abruptly — container bounds morph while leading/trailing badges and expanded content cross-fade and scale smoothly from shared origins.

### NotchNook (macOS Benchmark)
- **Standout UX:** Turns the top-center notch into a spatial **file shelf / drop zone** ("Tray") where users drag files to temporarily hold them while switching apps, alongside a sleek Now Playing card with animated audio bars and calendar/mirror widgets.
- **Lesson for Glass Notch:** The drag-and-drop Quick Tray must accept native Explorer `CF_HDROP` file drops *without* stealing window focus, preview dropped file icons/names cleanly, and support dragging files back out into any app.

### DynamicWin / Notchify / Windows Equivalents
- **Strengths:** Proves the concept on Windows 10/11 using a floating top-center capsule, Windows SMTC media integration (Spotify, Chrome/Edge, VLC), system volume/brightness HUD overlays, and Windows toast/clipboard shortcuts.
- **Common Pitfalls to Solve Better in Glass Notch:**
  1. **Accidental triggers on maximized window titlebars/tabs:** A floating notch sitting at `y = 6–10px` at top-center must be compact when idle, provide configurable hover-intent delay (e.g., `120ms`) or click-to-expand, and allow subtle vertical offset adjustment so browser tabs/window title bars remain usable.
  2. **Click-through leaks:** Many Electron/WPF clones leave a giant invisible rectangular capture area around the idle pill, blocking clicks in the top-center of browser windows. Glass Notch must dynamically clip its hit-test / window region (`SetWindowRgn` / hit-test bounds) strictly to the pill's active shape.
  3. **Fullscreen games & videos:** Must automatically suppress and hide during borderless/exclusive fullscreen apps, games, and YouTube fullscreen playback via `SHQueryUserNotificationState` + foreground window monitor-bounds detection.
  4. **Focus stealing:** Clicking play/pause or dropping files must NEVER steal keyboard focus from the active game, IDE, or document (`WS_EX_NOACTIVATE`).

---

## 2. Windows 11 Mica & Acrylic Design Guidelines (Microsoft Learn)

From Microsoft's Fluent Design System documentation for Materials:
1. **Acrylic vs. Mica:**
   - **Mica** samples the desktop wallpaper *once* and is meant for long-lived base windows (ideal for our **Settings window**).
   - **Acrylic** is a real-time frosted glass material (blur + noise texture + tint + luminosity) designed specifically for **transient, floating overlays and flyouts** (ideal for the **Glass Notch pill & expanded island**).
2. **Material Layer Anatomy:**
   - **Gaussian Blur Layer:** Real DWM background blur (`ACCENT_ENABLE_ACRYLICBLURBEHIND` / `DwmEnableBlurBehindWindow`).
   - **Luminosity & Tint Layer:** Controls how much background brightness bleeds through (`TintColor`, `TintOpacity`, `TintLuminosityOpacity`), ensuring readable foreground text on both pure white and pure black wallpapers.
   - **Noise / Grain Texture:** Subtle monochromatic fractal noise overlay (`~2–3%` opacity) that gives Acrylic its tactile frosted-glass depth instead of looking like a flat semi-transparent CSS div.
   - **Specular Border & Elevation:** Crisp `1px` top-lit inner highlight (`rgba(255,255,255,0.22)` dark mode / `rgba(255,255,255,0.65)` light mode) plus soft outer ambient shadow.
   - **Anti-Stacking Rule:** Never stack multiple translucent acrylic panes directly on top of one another; keep internal cards (e.g., album art, action pills, tray items) on subtle solid/tinted surfaces (`ControlFillColor`) over the single acrylic base.
3. **Graceful Degradation (Windows 10 & Accessibility):**
   - If Windows Transparency Effects are turned off, Battery Saver is active, or on Windows 10 builds without `DWMWA_SYSTEMBACKDROP_TYPE` Mica, automatically fall back to `ACCENT_ENABLE_ACRYLICBLURBEHIND` / `ACCENT_ENABLE_BLURBEHIND` or a high-contrast solid `FallbackColor`.

---

## 3. Desktop Stack Comparison Matrix

| Criterion | Tauri v2 + React/TS (`window-vibrancy`) | Electron + React/TS | Pure WinUI 3 (.NET 8) | Native .NET 8 Host (WinForms/Win32/WinRT) + System WebView2 + React/TS |
| :--- | :--- | :--- | :--- | :--- |
| **Idle RAM** | ~35–65 MB (Rust + WebView2) | ~140–240 MB (Chromium + Node + GPU) | ~25–50 MB (pure XAML) | ~55–85 MB (.NET 8 host + System WebView2; tunable via `MemoryUsageTargetLevel.Low`) |
| **Cold Start** | ~0.4–1.0s | ~1.5–2.8s | ~0.3–0.8s | ~0.5–1.1s |
| **Real Acrylic / Mica** | Native via `window-vibrancy` crate | Broken with `transparent: true` rounded pills without native C++ addon | Native `DesktopAcrylicController` / `MicaController` | Native Win32 `SetWindowCompositionAttribute` (`ACCENT_ENABLE_ACRYLICBLURBEHIND`), `DwmSetWindowAttribute` (Mica for Settings), & `DwmEnableBlurBehindWindow` |
| **Always-on-Top / No-Focus** | `WS_EX_NOACTIVATE` via `windows-rs` | Requires native addon or focus workarounds | Supported via Win32 interop | Direct Win32 `WS_EX_NOACTIVATE \| WS_EX_TOOLWINDOW \| WS_EX_TOPMOST` |
| **Click-Through Outside Pill** | `SetWindowRgn` / `set_ignore_cursor_events` | `setIgnoreMouseEvents(true, { forward: true })` | Win32 region/input pass-through | Direct Win32 `SetWindowRgn(CreateRoundRectRgn)` synced to pill geometry + OS-level pass-through |
| **Native Windows APIs (SMTC, CoreAudio, Brightness, Wi-Fi, Bluetooth, Drag-Drop)** | Requires `windows` Rust crate & custom WinRT bindings | **Missing** — must spawn external native helper anyway | Native C#/WinRT (`net8.0-windows10.0.19041.0`) | **100% Native C#/WinRT + Win32 COM** directly inside the host process (zero extra helper processes) |
| **UI Craft & Browser Preview** | Full React + Tailwind + Framer Motion | Full React + Tailwind + Framer Motion | XAML only (harder to preview in browser or share design system) | Full **React 19 + TypeScript (strict) + Vite + Tailwind + Framer Motion** (exact browser preview parity!) |
| **Installer / Portable Size** | ~8–15 MB | ~90–130 MB | ~25–55 MB | ~24–30 MB NSIS installer / ~65 MB self-contained portable `.exe` (no runtime prerequisites) |
| **Local Buildability on Host** | **Blocked:** Missing Rust (`cargo`/`rustc`) AND MSVC C++ Build Tools / Windows SDK (requires Admin install outside project) | Buildable via npm, **but** fails `< 80 MB` RAM, slow startup, needs native C++ addon for shaped Acrylic + SMTC | Requires Windows App SDK workloads | **Immediately buildable & testable** using installed `.NET 8.0.318 SDK` + `Node 22` + preinstalled `WebView2 158.x` with zero admin elevation |

---

## 4. Conclusion
**Selected Architecture:** **Native .NET 8 Windows Desktop Host (C# Win32/DWM/WinRT) + Microsoft Edge WebView2 + React 19 + TypeScript (strict) + Vite + Tailwind CSS + Framer Motion**.

It reproduces the exact Tauri v2 architectural model on Windows (lightweight native host + preinstalled system WebView2 + modern React/Framer Motion UI) while giving **first-class native access** to Windows SMTC, CoreAudio, WMI brightness, Wi-Fi, Bluetooth, DWM Acrylic/Mica, `WS_EX_NOACTIVATE`, `SetWindowRgn` click-through, and native Explorer `DoDragDrop` — and compiles, tests, and packages 100% cleanly on this machine without admin rights or external toolchain installs.
