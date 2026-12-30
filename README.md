# Glass Notch: a Dynamic Island for Windows that dances to your music

[![Build](https://github.com/cosmichackerx/glass-notch/actions/workflows/build.yml/badge.svg)](https://github.com/cosmichackerx/glass-notch/actions/workflows/build.yml)
[![Release](https://img.shields.io/github/v/release/cosmichackerx/glass-notch)](https://github.com/cosmichackerx/glass-notch/releases/latest)
[![License: MIT](https://img.shields.io/badge/license-MIT-blue.svg)](LICENSE)

A free, open-source **Dynamic Island for Windows 11 and Windows 10**, with a live **music visualizer**, media controls, an app launcher and clipboard history. It rests at the edge of your screen, opens when you hover or click, and dances to your music. It never takes keyboard focus, and clicks beside it go straight through to your apps.

![Animation: heavy beats send Skyline, Screen wave, Echo rings and Light sweep across a Windows desktop](docs/images/demo.gif)

**[Download the latest version](https://github.com/cosmichackerx/glass-notch/releases/latest)** · [What it does](#what-it-does) · [Pictures](#pictures) · [How it works](#how-it-works) · [Build it yourself](#build-it-yourself)

If you like it, a star helps other people find it. Questions and ideas are welcome in [Discussions](https://github.com/cosmichackerx/glass-notch/discussions).

---

## What it does

```mermaid
mindmap
  root((Glass Notch))
    Music
      Play, pause, skip, seek
      Five live visualizers
      Big-beat bursts
      Skip ad button
    Island
      Six shapes
      Seven glass themes
      Colours that follow the beat
      Move it anywhere
    Controls
      Wi-Fi and Bluetooth
      Volume and brightness
      Screen snip
      Scratchpad
    Apps
      Finds installed apps
      Pin up to eight
      Rescan
    Alerts
      Charging card
      Volume and brightness
      Clipboard copies
    Fits your PC
      OLED and LCD tuning
      Several monitors
      Hides in full screen
      Reduced motion
```

- **Music:** shows and controls what is playing in Spotify, YouTube in a browser, VLC and other apps that report to Windows.
- **Visualizer:** Halo Pulse, Bass Ripples, Spectrum Skirt, Orbit Sparks and Side Waves react to what your speakers play. Sound is analysed live and never recorded.
- **Big-beat burst** (off by default): only the heaviest beats reach across the whole screen, for about a second.
- **Quick launch:** finds the apps installed on your PC, with their own icons, and pins up to eight to the island.
- **Charging card:** time until full, watts and battery health, in six animated scenes.
- **Quick controls:** Wi-Fi, Bluetooth, sound, volume, brightness, screen snip and a scratchpad.
- **Clipboard history:** the text you copied recently, one click away, as a list, cards or compact rows.
- **Music stage** (off by default): dragons and anime heroes dance by the clock while music plays, alone, in combos or as a whole team, slow or fast to match the song.

---

## Pictures

*Taken in the app's preview mode, with sample data. The bursts are drawn by the app's own effect code.*

| At rest | On hover |
| :---: | :---: |
| ![Island at rest](docs/images/idle.jpg) | ![Island on hover with playback buttons](docs/images/peek.jpg) |

| Now Playing | Controls |
| :---: | :---: |
| ![Now Playing panel](docs/images/media.jpg) | ![Quick controls panel](docs/images/controls.jpg) |
| **Clips** | **Apps** |
| ![Clipboard history panel](docs/images/clips.jpg) | ![Pinned apps panel](docs/images/apps.jpg) |

### Big-beat bursts

![The Skyline burst hanging from the top of the screen](docs/images/hero.jpg)

![The six burst styles: Screen wave, Edge thump, Echo rings, Skyline, Light sweep and Spark shower](docs/images/bursts.jpg)

### Settings

| Look | Music |
| :---: | :---: |
| ![Look settings](docs/images/settings-look.jpg) | ![Music settings](docs/images/settings-music.jpg) |
| **Apps** | **Charging** |
| ![Apps settings](docs/images/settings-apps.jpg) | ![Charging settings](docs/images/settings-charging.jpg) |

---

## Install

You need Windows 10 (version 2004 or newer) or Windows 11, 64-bit, with the [WebView2 Runtime](https://developer.microsoft.com/microsoft-edge/webview2/). Windows 11 already has it.

| File | What it does |
| :--- | :--- |
| `GlassNotch-Setup.exe` | Installs the app for your user, with shortcuts and an uninstaller |
| `GlassNotch-Portable.exe` | Runs from any folder without installing |

Get either one from the [latest release](https://github.com/cosmichackerx/glass-notch/releases/latest). The files are not code-signed yet, so Windows may show an "unknown publisher" warning. Each release lists SHA-256 checksums, so you can check your download.

## Use it

```mermaid
stateDiagram-v2
    direction LR
    [*] --> Rest
    Rest --> Peek: hover
    Peek --> Rest: move away
    Peek --> Open: click or keep hovering
    Rest --> Open: Ctrl + Alt + N
    Open --> Rest: move away or Ctrl + Alt + N
    Rest --> Alert: volume, charger, copy
    Alert --> Rest: a few seconds
    Rest --> Hidden: full-screen app
    Hidden --> Rest: back to the desktop
```

| Action | Result |
| :--- | :--- |
| `Ctrl` + `Alt` + `N` | Open or close the island |
| Left-click the tray icon | Open or close the island |
| Right-click the tray icon | Pause, Settings or Quit |
| Two-finger swipe over the island | Previous or next song |

Your settings are kept in `%APPDATA%\GlassNotch`.

---

## How it works

The interface is a web page, and a small Windows program hosts it and talks to the system. They exchange short messages.

```mermaid
flowchart LR
    subgraph win [Windows]
        media[Media sessions]
        sound[Speaker sound]
        sys[Battery, Wi-Fi, Bluetooth, volume]
        list[Installed apps]
    end
    subgraph host [Windows host: C# and .NET 10]
        services[Services]
        effects[Visualizer and burst windows]
        store[(Settings file)]
    end
    subgraph ui [Interface: React and TypeScript]
        island[Island]
        settings[Settings]
    end
    media --> services
    sound --> services
    sys <--> services
    list --> services
    services --> effects
    services <--> store
    services <-->|messages| island
    services <-->|messages| settings
```

### From a beat to a burst

Every kick is compared with the song's own recent kicks, so a loud song doesn't fire all the time and a quiet one still has its big moments.

```mermaid
flowchart TD
    kick([A kick is heard]) --> learn{Enough kicks to know<br/>what is typical?}
    learn -->|no| wait[Keep listening]
    learn -->|yes| strong{Much stronger than usual,<br/>or the end of a quiet break?}
    strong -->|no| small[Only the island reacts]
    strong -->|yes| gap{Long enough since<br/>the last burst?}
    gap -->|no| small
    gap -->|yes| burst([Burst across the screen])
```

### Opening a pinned app

```mermaid
sequenceDiagram
    actor You
    participant UI as Settings and island
    participant Host as Windows host
    participant Win as Windows
    You->>UI: Open Settings, Apps
    UI->>Host: Scan
    Host->>Win: List the installed apps
    Win-->>Host: Names, then icons
    Host-->>UI: Show the list
    You->>UI: Pin an app, then click it on the island
    UI->>Host: Open this app
    Note over Host: Opens only apps you pinned
    Host->>Win: Start it
```

---

## Build it yourself

You need Node.js 20 or newer and the .NET 10 SDK. The installer also needs [NSIS 3](https://nsis.sourceforge.io/).

```powershell
npm install

# Interface only, in the browser with sample data: http://localhost:5173
npm run dev

# Checks
npm run typecheck
npm run lint
npm run test:run
npm run build   # the host tests need the built interface
dotnet test native\GlassNotch.Tests\GlassNotch.Tests.csproj

# Both exe files, into dist\
powershell -ExecutionPolicy Bypass -File scripts\build.ps1
```

| Folder | Contents |
| :--- | :--- |
| `src/` | Interface: React 19, TypeScript, Tailwind CSS, Framer Motion |
| `native/GlassNotch.Host/` | Windows host: .NET 10, WinForms, WebView2 |
| `native/GlassNotch.Tests/` | Host tests |
| `installer/`, `scripts/` | Installer and build scripts |

### Releases

GitHub Actions tests and builds every push. A version tag also publishes a release:

```mermaid
flowchart LR
    push([Push to main]) --> check[Test and build]
    tag([Push a tag such as v1.2.0]) --> check
    check --> files[Portable app, installer, checksums]
    files -->|only for a tag| release([GitHub release])
```

To make one: set the new version, add it to [CHANGELOG.md](CHANGELOG.md), then push a tag with the same number.

---

## Known limits

- Brightness works on laptop screens. Most external monitors don't let Windows change it.
- The OLED look has not been tested on a real OLED screen yet.
- The files are not code-signed. Windows 11 with Smart App Control turned on may block them.

## License

[MIT](LICENSE)

Glass Notch is an independent project and is not affiliated with Apple. Dynamic Island is a trademark of Apple Inc.
