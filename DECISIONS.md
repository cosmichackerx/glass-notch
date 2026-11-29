# Architecture Decision Records — Glass Notch

## ADR-001: Native .NET 8 Host + System WebView2 + React/TypeScript instead of Tauri v2 or Electron
- **Status:** Accepted
- **Context:** The project prompt recommends Tauri v2 + React/TS (`window-vibrancy`) by default, while explicitly authorizing picking another stack if research gives a clear reason. On this Windows 11 Pro build machine (`10.0.26300`), neither Rust (`rustc`/`cargo`) nor MSVC C++ Build Tools (`cl.exe`, `link.exe`, Windows SDK `.lib`s) are installed, and installing Visual Studio Build Tools requires Administrator privileges and gigabytes of system-wide files outside the workspace. Meanwhile, Node.js `v22.23.3`, Edge WebView2 Runtime `158.0.4370.45`, and `.NET 8.0.318 SDK` (`Microsoft.WindowsDesktop.App.Ref`) are already installed locally.
- **Options Considered:**
  1. **Tauri v2:** Blocked from compiling locally without Rust + MSVC C++ Build Tools + Admin rights.
  2. **Electron:** Buildable via npm, but idle RAM is ~150–240 MB (violating the `< 80 MB` target), cold start ~1.5–2.5s, installer ~110 MB, lacks Windows SMTC/CoreAudio/Brightness/Wi-Fi APIs without spawning a separate native helper, and `backgroundMaterial: 'acrylic'` fails on transparent rounded-pill cutouts without a custom C++ N-API addon.
  3. **Pure WinUI 3:** Low RAM, but XAML lacks the React + Framer Motion browser-preview workflow and adds Windows App SDK bootstrap complexity.
  4. **.NET 8 C# Native Windows Host + System Edge WebView2 + React/TypeScript/Vite/Tailwind/Framer Motion:** Same architectural split as Tauri v2 on Windows (thin native host + preinstalled WebView2 + web UI), built with `dotnet` (`net8.0-windows10.0.19041.0`).
- **Decision:** Adopt **Option 4 (.NET 8 Native Host + System WebView2 + React 19 + TypeScript + Vite + Tailwind + Framer Motion)**.
- **Consequences:**
  - Native Windows APIs (SMTC, CoreAudio `IAudioEndpointVolume`, WMI brightness, `GetSystemPowerStatus`, `wlanapi.dll`, Bluetooth, `SHQueryUserNotificationState`, `DoDragDrop`, `RegisterHotKey`, DWM Acrylic/Mica) are implemented directly in strongly-typed C# with zero external helper executables.
  - WebView2 is already present on Windows 11 and modern Windows 10, keeping installers small and memory shared with the OS WebView2 runtime.
  - Self-contained single-file publish (`win-x64`) guarantees the portable `.exe` and NSIS installer run on clean Windows 10/11 machines even without `.NET 8` preinstalled.
  - Local NuGet package cache is pinned to `.nuget/packages` inside the workspace so builds remain isolated from user-global caches where possible.

---

## ADR-002: Windowing, DWM Glass Backdrop, Focus Protection, and Click-Through Strategy
- **Status:** Accepted
- **Context:** The floating notch must sit above normal windows (`WS_EX_TOPMOST`), never steal focus when clicked or hovered (`WS_EX_NOACTIVATE`), never appear in Taskbar or Alt+Tab (`WS_EX_TOOLWINDOW`), expose true desktop blur inside its pill contour, and pass mouse clicks transparently outside its active pill shape.
- **Decision:**
  - Use `WS_EX_TOOLWINDOW | WS_EX_NOACTIVATE | WS_EX_TOPMOST` on the Notch HWND and intercept `WM_MOUSEACTIVATE` returning `MA_NOACTIVATE` so clicking play/pause or tabs never unfocuses the active game, IDE, or browser.
  - Use a synchronized **Glass Backdrop Layer + Transparent WebView2 Overlay** (or single-HWND DWM region blur tested during prototyping on Win11 `26300`): apply Win32 `SetWindowCompositionAttribute` (`ACCENT_ENABLE_ACRYLICBLURBEHIND` on Win10/11) clipped dynamically via `SetWindowRgn(CreateRoundRectRgn)` to the current animated pill bounds, paired with WebView2 `DefaultBackgroundColor = Transparent` for specular highlights, grain texture, crisp typography, and soft drop shadow.
  - Dynamically synchronize `SetWindowRgn` to the exact active pill geometry (idle, alert, expanded) so OS-level hit-testing outside the pill passes 100% straight through to underlying windows with zero input blocking.
  - For the Settings window (a standard long-lived window), use native Windows 11 **Mica** (`DwmSetWindowAttribute(DWMWA_SYSTEMBACKDROP_TYPE = DWMSBT_MAINWINDOW)`) with automatic Acrylic/solid fallback on Windows 10 (`Build < 22000`).

---

## ADR-003: Packaging & Installer Toolchain
- **Status:** Accepted
- **Context:** Step 6 requires a signed-ready Windows installer (NSIS or MSI) plus a portable `.exe`.
- **Decision:**
  - Build **Portable EXE** via `dotnet publish -c Release -r win-x64 --self-contained true -p:PublishSingleFile=true -p:IncludeNativeLibrariesForSelfExtract=true -p:EnableCompressionInSingleFile=true`, outputting `dist/GlassNotch-Portable.exe` (which embeds the Vite-built React frontend as embedded resources or side-by-side bundled content served via WebView2 Virtual Host Mapping).
  - Build **NSIS Installer** (`dist/GlassNotch-Setup.exe`) using a project-local portable NSIS 3.x distribution stored in `.tools/nsis/` (downloaded cleanly into the workspace with no admin installation), supporting Start Menu shortcut, Desktop shortcut option, clean uninstaller, and launch-on-finish.

---

## ADR-004: Settings Persistence & Schema Versioning
- **Status:** Accepted
- **Context:** User settings must persist safely across restarts and upgrades in `%APPDATA%\GlassNotch`.
- **Decision:**
  - Store `%APPDATA%\GlassNotch\settings.json` with a `version: 1` schema field and atomic temp-file-then-replace writes.
  - Provide an injectable storage path override (`--config-dir` / `GLASSNOTCH_CONFIG_DIR`) so automated tests and E2E smoke tests never pollute the user's real `%APPDATA%\GlassNotch` directory.

---

## ADR-005: Strict Static Analysis & Quality Gates
- **Status:** Accepted
- **Context:** The prompt mandates TypeScript strict mode and Rust `clippy` (or the equivalent lint for the chosen stack), plus Vitest unit/component tests.
- **Decision:**
  - **Frontend:** TypeScript `strict: true`, `noUnusedLocals`, `noUnusedParameters`, `noImplicitAny`, ESLint with `@typescript-eslint` (`no-explicit-any: error`), Vitest + React Testing Library.
  - **Native Backend (.NET 8):** `<Nullable>enable</Nullable>`, `<TreatWarningsAsErrors>true</TreatWarningsAsErrors>`, `<AnalysisLevel>latest-recommended</AnalysisLevel>`, `<EnforceCodeStyleInBuild>true</EnforceCodeStyleInBuild>`, plus `xUnit` unit tests for settings serialization, state machines, monitor geometry math, and fullscreen detection logic.
