# Product Specification — Glass Notch v1.3.0

## 1. Overview
**Glass Notch** is a lightweight Windows 10/11 desktop utility that places a floating, frosted-glass "Dynamic Island" pill at the top-center of the primary (or selected) monitor. It stays minimal and unobtrusive while idle, responds with fluid 60fps spring animations on hover/click or live system events, provides instant media & utility controls without stealing focus, and auto-hides whenever a fullscreen app or game is active.

---

## 2. Core MVP Features

### 2.1 Idle Notch Pill
- Compact frosted-glass capsule centered horizontally at the top of the screen (`default: 196 × 34 px`, configurable Small / Medium / Large, with configurable vertical `topOffsetPx` `4–24 px`).
- Visuals: Native Windows Acrylic blur + subtle fractal glass grain + adaptive dark/light tint + 1px specular border glow + soft ambient shadow.
- Window behavior:
  - Always on top (`WS_EX_TOPMOST`).
  - Hidden from Taskbar & `Alt+Tab` (`WS_EX_TOOLWINDOW`).
  - Non-focus-stealing (`WS_EX_NOACTIVATE` + `WM_MOUSEACTIVATE -> MA_NOACTIVATE`).
  - **Idle content:** Glanceable micro-telemetry depending on enabled widgets and active state:
    - When media is playing: mini album art thumbnail + animated 3-bar equalizer + compact track title or status dot.
    - When media is idle: crisp time (`HH:mm`), subtle battery badge (or AC glyph on desktops without batteries), and Wi-Fi status dot.
- **Click-through outside the pill:** Only the pill's rounded geometry captures pointer input; all surrounding screen pixels pass clicks directly to windows underneath.

### 2.2 Spring Expansion & Shape Morphing
- **Triggers:**
  - Hovering over the idle pill for a short hover-intent threshold (`140 ms`, prevents accidental flashes when dragging browser tabs) OR clicking the pill OR pressing the global hotkey (`Ctrl+Alt+N`).
  - Moving pointer outside the expanded island collapses it back to Idle after a short grace delay (`280 ms`), unless pinned or while dragging/interacting with controls.
- **Expanded Island (`~436 × 272 px` standard):**
  - Smooth, slow spring morphing (`stiffness: 155, damping: 24, mass: 1.2` default) with synchronized native `SetWindowRgn` updates and `AnimatePresence mode="wait"` content transitions.
  - **Tabs / Sections inside Expanded Island:**
    1. **Now Playing (`overview`):** Header with tabs, battery % / charging badge (or desktop AC indicator), Wi-Fi indicator, live clock, and Settings gear button. Main body shows the SMTC Media Player card (with Copy Track button) or a `"No Media Playing"` card with a large clock, the date and a small **Snip** button. Wi-Fi, Bluetooth and the volume slider live only in Controls.
    2. **Clips (`clipboard`):** Live Windows Clipboard History captured via `WM_CLIPBOARDUPDATE` with 1-click copy, item delete, and clear history actions. The list scrolls, and switches between **List**, **Cards** and **Compact**.
    3. **Controls (`tools`):** One row of small round buttons (**Wi-Fi**, **Bluetooth**, **Sound/Mute**, **Screen Snip**, **Windows Settings**), filled with the accent colour when on (Wi-Fi and Bluetooth only show when the PC has them), then live Volume & Brightness sliders and the auto-saved **Quick Scratchpad**.

### 2.3 Windows Media Widget (SMTC)
- Integrates natively with `Windows.Media.Control.GlobalSystemMediaTransportControlsSessionManager` (Spotify, Chrome/Edge YouTube, VLC, Apple Music, Tidal, etc.).
- Displays: Track title, artist, source app badge, square rounded album artwork (extracted asynchronously from SMTC `ThumbnailReference` stream as a data URI), playback status (`Playing` / `Paused`), animated audio spectrum bars, and live timeline progress bar + timestamps (`mm:ss`).
- Controls: `Play/Pause`, `Previous`, `Next`, and seek-scrubbing if the active player reports timeline seeking support.
- Graceful fallback when no media session is active: clean `"No Media Playing"` state with quick launch/status hint.

### 2.4 System Telemetry (Clock, Date, Battery, Wi-Fi)
- **Clock & Date:** Live local time (`12h` / `24h` format option) + weekday/date (`Sun, Nov 29`).
- **Battery & Power (`GetSystemPowerStatus`):** Battery percentage (`0–100%`), charging bolt indicator, low-battery accent warning (`<= 20%`), Battery Saver awareness. On desktop PCs (`BatteryFlag == 128` / no system battery), automatically displays `"AC Power"` cleanly instead of `"0%"` or `"Unknown"`.
- **Wi-Fi Status (`wlanapi.dll` + network fallback):** Connected SSID, signal strength bars (`0–100%`), or graceful `"Ethernet"` / `"Offline"` badge when Wi-Fi adapter is absent or disconnected.

### 2.5 Live Activity Pop-Ups (Compact Island Alerts)
- Transient pill expansions (`~288 × 42 px` or `~304 × 52 px`) triggered automatically by real Windows events, auto-collapsing back to Idle after `2.2–3.0 s`:
  1. **Volume / Mute Change:** CoreAudio `IAudioEndpointVolume` callback shows speaker/muted icon + animated accent level bar + percentage.
  2. **Brightness Change:** WMI `WmiMonitorBrightness` polling/event shows sun icon + animated level bar + percentage (only emitted on supported displays).
  3. **Charger Plugged / Unplugged:** `WM_POWERBROADCAST` shows emerald charging pill (`"Charging · 84%"` or `"On Battery"`).
  4. **Bluetooth Device Connected / Disconnected:** WinRT/DeviceWatcher shows headphones/device icon + device name (`"AirPods Pro Connected"`).
  5. **Wi-Fi Radio Toggled / Clipboard Copied:** Brief confirmation flash (`"Wi-Fi Enabled"`, `"Wi-Fi Disabled"`, `"Copied to Clipboard"`).

### 2.5.1 Music Stage
- Dancers on the taskbar next to the clock (`StageWindow`, a click-through layered window), shown only while media plays. Hidden when paused, in full-screen apps, and while a Windows panel or notification covers their place (`ShellPanels`). Off by default.
- **Who:** one chosen character; `auto`, one per song after listening for 3 s; or `random`, a line-up of one, two, three or all twelve (`Lineups`). A random line-up changes with the song, or on a drop or change of pace, at most every 10 s.
- **Moves:** `MoodMeter` judges the last 6 s as slow, normal or fast, and `Routine` picks fitting dances for eight beats at a time. Groups dance together, in a wave, mirrored, around a soloist, or as a duel.
- Dances are pre-drawn (`assets/stage`, `scripts/characters`): 24 frames over two beats, or 48 over four for slow ones. One quiet background thread loads them; only their visible part is kept, with up to 40 MB of recent dances for reuse.

### 2.6 Clipboard History & System Radio Control
- **Clipboard Listener:** `AddClipboardFormatListener` captures text snippets cleanly on `WM_CLIPBOARDUPDATE` into an in-memory history list for 1-click reuse.
- **WinRT Radio & Personalization Control:** `Windows.Devices.Radios.Radio` toggles Wi-Fi and Bluetooth radios programmatically (without elevation); Windows Dark/Light OS mode updates `HKCU\Software\Microsoft\Windows\CurrentVersion\Themes\Personalize` and broadcasts `WM_SETTINGCHANGE("ImmersiveColorSet")`.

### 2.7 Settings Window
- Standard Windows desktop window styled with **Windows 11 Mica** (Acrylic/solid fallback on Windows 10), full keyboard accessibility (`Tab`, `Enter`, `Space`, `Esc`), and live instant preview in the Notch:
  - **Appearance:** Theme (`Dark` / `Light` / `Auto` following Windows theme), Blur Intensity (`0–100%`), Accent Color (presets + custom hex), Notch Size (`Compact` / `Standard` / `Large`), Top Offset (`4–24 px`), Monitor selector (when multiple monitors exist).
  - **Behavior:** Auto-hide in fullscreen apps/games (`On` / `Off`), Expand trigger (`Hover + Click` / `Click Only`), Hover delay (`ms`), Global shortcut (`Ctrl+Alt+N`), Reduced Motion toggle, Launch at Windows Startup (`HKCU\...\Run`).
  - **Widgets & Alerts:** Individual toggles for Media Player, Clock & Date, Battery & Wi-Fi, Clipboard History, Quick Controls & Tools, and Live Activity Alerts (Volume, Brightness, Power, Bluetooth).
  - **Actions:** Reset to Defaults, Open Config Folder (`%APPDATA%\GlassNotch`), Version & Diagnostics readout.

### 2.8 System Tray Icon
- Glass-styled monochrome/accent-adaptive tray icon in Windows Notification Area.
- Left-click toggles the notch visibility or expands/collapses it; right-click context menu provides:
  - `Toggle Notch (Ctrl+Alt+N)`
  - `Pause / Hide Notch` (checked state)
  - `Settings...`
  - `Quit Glass Notch`

---

## 3. Non-Functional Targets & Constraints
| Target | Goal | Verification Method |
| :--- | :--- | :--- |
| **Idle Memory** | `< 80 MB` target (working set / private bytes) | Measured via `Get-Process` / Task Manager after 60s idle; optimize WebView2 memory target & GC |
| **Idle CPU** | `~0%` (`< 0.5%` avg) | Measured over 30s idle trace; pause CSS animations when hidden/idle |
| **Cold Start** | `< 1.5 s` to first painted pill | Measured via timestamped startup instrumentation |
| **Fullscreen Auto-Hide** | Hides reliably during exclusive/borderless fullscreen games & video | `SHQueryUserNotificationState` + foreground rect vs monitor rect check (`250 ms` timer) |
| **DPI & Multi-Monitor** | Crisp rendering across `100%`, `125%`, `150%`, `200%` DPI and multi-monitor setups | `PerMonitorV2` DPI awareness + logical-to-physical conversion using monitor DPI |
| **Click-Through** | Zero blocked clicks outside active pill contour | Dynamic `SetWindowRgn` matching current animated capsule bounds |
| **Resilience** | Zero crashes if media, battery, Wi-Fi, brightness, or Bluetooth APIs are unavailable | Defensive try/catch + capability flags + graceful UI fallbacks |

---

## 4. Planned v1.1 Post-MVP Enhancements
- Windows Notification Mirroring (via `UserNotificationListener`, requires user permission / package identity check).
- Clipboard History Preview widget.
- Calendar Next Event integration (Outlook / Windows Calendar).
- Per-monitor independent notch instances & custom media visualizer themes.
