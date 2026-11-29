# Design System — Glass Notch

**Design Philosophy:** Glass Notch merges Apple Dynamic Island's organic, fluid physics with Microsoft Windows 11 Fluent Acrylic craft. It feels like a physical optical lens floating just beneath the top bezel — weightless when idle, razor-sharp when active, and legible over any desktop wallpaper.

---

## 1. Glass Material Architecture (4-Layer Stack)

Following Windows 11 Acrylic guidelines without stacking translucent panels:

| Layer | Implementation | Dark Mode Values | Light Mode Values |
| :--- | :--- | :--- | :--- |
| **L1: Backdrop Blur** | Native Win32 `ACCENT_ENABLE_ACRYLICBLURBEHIND` clipped to pill `HRGN` (Browser preview: CSS `backdrop-filter: blur(var(--glass-blur)) saturate(180%)`) | `blur(24px–38px)` scaled by user Blur Intensity (`0–100%`) | `blur(24px–38px)` scaled by user Blur Intensity (`0–100%`) |
| **L2: Adaptive Tint & Luminosity** | Dual-stop radial/vertical tint overlay preventing background blowout | `rgba(14, 16, 22, 0.72)` top to `rgba(10, 12, 18, 0.84)` bottom | `rgba(246, 248, 252, 0.76)` top to `rgba(236, 240, 248, 0.86)` bottom |
| **L3: Micro-Grain Texture** | Inline SVG `feTurbulence` fractal noise overlay (`pointer-events: none`) | `opacity: 0.028`, `mix-blend-mode: overlay` | `opacity: 0.022`, `mix-blend-mode: multiply` |
| **L4: Specular Rim & Shadow** | Outer 1px rim gradient + top inner hairline + ambient drop shadow | Border `rgba(255,255,255,0.16)` top highlight `inset 0 1px 0 rgba(255,255,255,0.22)`; shadow `0 12px 32px rgba(0,0,0,0.48)` | Border `rgba(15,23,42,0.12)` top highlight `inset 0 1px 0 rgba(255,255,255,0.85)`; shadow `0 12px 32px rgba(15,23,42,0.18)` |

### Anti-Stacking Rule for Internal Cards
Content resting *inside* the expanded island (media card surface, tray file chips, utility pills) uses crisp **non-blurred** elevated fills (`rgba(255,255,255,0.06)` in dark mode / `rgba(15,23,42,0.05)` in light mode) with `1px` hairline strokes (`rgba(255,255,255,0.08)` / `rgba(15,23,42,0.08)`), ensuring clean hierarchy and zero muddy double-blur seams.

---

## 2. Color & Semantic Tokens

- **Primary Foreground:**
  - Dark: `#F8FAFC` (`96%` crisp white), Secondary `#CBD5E1` (`68%`), Muted `#94A3B8` (`52%`)
  - Light: `#0F172A` (`94%` deep slate), Secondary `#334155` (`72%`), Muted `#64748B` (`56%`)
- **Accent Palette (User Selectable + Custom Hex):**
  - **Glacier Blue (Default):** `#38BDF8` (hover `#7DD3FC`)
  - **Aurora Violet:** `#A78BFA`
  - **Emerald Pulse:** `#34D399`
  - **Amber Gold:** `#FBBF24`
  - **Rose Quartz:** `#FB7185`
  - **Pure Mono:** `#E2E8F0` (Dark) / `#1E293B` (Light)
- **Semantic Status Colors:**
  - **Charging / Connected:** `#34D399` (soft mint glow)
  - **Low Battery / Warning:** `#F59E0B` (`<= 20%`) / `#EF4444` (`<= 10%`)
  - **Muted / Offline:** `#94A3B8`
  - **Playing Equalizer:** Derived dynamically from user Accent (or subtle warm album tint when available)

---

## 3. Typography

- **Primary Stack:** `'Segoe UI Variable Text', 'Segoe UI Variable Display', 'Inter', -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif`
- **Numeric Precision:** All clocks, percentages, timers, and track progress timestamps enforce `font-variant-numeric: tabular-nums` so numbers never jitter horizontally as seconds tick.
- **Type Scale:**
  - **Idle Pill Time / Mini Track:** `12px`, weight `600`, tracking `-0.01em`
  - **Expanded Clock Display:** `22px`, weight `600`, tracking `-0.025em`
  - **Track Title:** `14px`, weight `600`, single-line ellipsis (`max-width` guarded)
  - **Track Artist / Sub-label:** `12px`, weight `500`, secondary foreground
  - **Micro Badges / Tabs / Captions:** `11px`, weight `600`, tracking `0.01em`
  - **Settings Section Header:** `13px`, weight `600`

---

## 4. Geometry, Sizing & Concentric Radii

Maintaining concentric curvature (`R_outer = R_inner + padding`):

| State / Preset | Compact Size | Standard Size (Default) | Large Size | Outer Radius |
| :--- | :--- | :--- | :--- | :--- |
| **Idle (Clock/Telemetry)** | `168 × 30 px` | `192 × 34 px` | `220 × 38 px` | `9999px` (full capsule) |
| **Idle + Active Media** | `216 × 32 px` | `248 × 36 px` | `280 × 40 px` | `9999px` |
| **Hover Peek** | `248 × 36 px` | `282 × 40 px` | `312 × 44 px` | `9999px` |
| **Live Alert Pop-Up** | `268 × 42 px` | `300 × 46 px` | `332 × 50 px` | `23px–25px` |
| **Expanded Island** | `384 × 204 px` | `420 × 222 px` | `456 × 240 px` | `28px` |

- **Inner Card Radius:** `16px` inside `12px`–`14px` outer island padding (`16 + 12 = 28px` concentric alignment!).
- **Album Art Radius:** `12px` (`56 × 56 px` or `62 × 62 px`).
- **Control Button Pill Radius:** `9999px` (play/pause circle `38 × 38 px`, prev/next `32 × 32 px`).

---

## 5. Motion System (Framer Motion Physics)

- **Primary Island Morph (`SPRING_ISLAND`):**
  - `type: "spring"`, `stiffness: 390`, `damping: 31`, `mass: 0.88`
  - Produces crisp ~320ms expansion with delicate organic settling and zero mushy overshoot.
- **Alert Pop-Up (`SPRING_ALERT`):**
  - `type: "spring"`, `stiffness: 450`, `damping: 28`, `mass: 0.8`
  - Snappy pop-in for volume/brightness/charger/Bluetooth changes.
- **Inner Content Crossfade:**
  - `duration: 0.18s`, `ease: [0.22, 1, 0.36, 1]` with `AnimatePresence mode="popLayout"` so state switches never jump vertically.
- **Reduced Motion Mode (`settings.reducedMotion || prefers-reduced-motion`):**
  - Replaces spring overshoot and equalizer oscillations with clean `120ms` opacity crossfades and static equalizer bars.

---

## 6. Island State Matrix

1. `idle`: Minimal frosted pill showing Clock + Status dots (Battery, Wi-Fi), or Mini Album Art + Equalizer + Track Title when media plays.
2. `hover-peek`: Subtle horizontal & vertical breath (`+12%` width, luminous specular border boost, quick action affordance / chevron hint) during the `140ms` hover-intent window or when `click-only` mode hovers.
3. `expanded` (3 tabs):
   - **Media & Overview:** Top telemetry strip (Clock + Date, Battery %, Wi-Fi SSID/Strength, Settings gear) + Rich Media Card (Artwork, Title, Artist, Source Pill, Scrubber + Time, Prev/Play-Pause/Next, live Audio Equalizer) + Quick Volume/Brightness mini bar or fallback card when idle.
   - **Quick Tray:** Drag-and-drop staging shelf (`Drop files here to hold`), file cards with icon/type badge, size, drag-out handle (`DoDragDrop`), open folder, remove, `"Drag All"` & `"Clear"` actions.
   - **Utilities:** Interactive Focus Timer / Stopwatch (`+1m`, `+5m`, Start/Pause/Reset, shows compact countdown right inside the Idle pill while running!) + Live Audio Volume & Display Brightness sliders.
4. `alert` (auto-dismiss `2.4s`, interruptible):
   - **Volume / Mute:** Speaker wave / mute icon + smooth animated progress bar + `%`.
   - **Brightness:** Sun rays icon + smooth animated progress bar + `%`.
   - **Power / Charger:** Emerald lightning bolt + `"Charging · 86%"` or amber `"On Battery · 85%"`.
   - **Bluetooth:** Headphones/device icon + `"Connected · Sony WH-1000XM5"`.
   - **Tray Drop Confirmation:** Tray check icon + `"Added 2 files to Quick Tray"`.
5. `hidden`: Smoothly collapsed/unrendered (`opacity: 0`, region zeroed) when paused or when a fullscreen app/game is detected.

---

## 7. Accessibility & Contrast Guarantees
- **Minimum Contrast:** All primary labels use `>= 7:1` contrast against the tinted glass backdrop; secondary labels use `>= 4.5:1`.
- **Adaptive Scrim:** Even at `0%` blur intensity or over pure white (`#FFFFFF`) wallpapers, the adaptive tint floor preserves at least `0.68` dark opacity in Dark Mode (and `0.80` frost opacity in Light Mode), preventing unreadable text.
- **Keyboard Navigation (Settings):** Logical `Tab` order, visible `2px` accent focus rings (`focus-visible`), `Space`/`Enter` toggles, `Arrow` keys on sliders/tabs, `Esc` closes modals/settings.
