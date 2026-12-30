export type ThemePreference =
  | 'dark'
  | 'light'
  | 'auto'
  | 'aurora'
  | 'emerald-mist'
  | 'crimson-velvet'
  | 'high-contrast';

export type ResolvedThemeId =
  | 'dark'
  | 'light'
  | 'aurora'
  | 'emerald-mist'
  | 'crimson-velvet'
  | 'high-contrast';

export type EffectiveTheme = 'dark' | 'light';
export type NotchSizePreset = 'compact' | 'standard' | 'large';
export type ExpandMode = 'hover-and-click' | 'click-only';
export type TimeFormat = '24h' | '12h';
export type MotionSpeed = 'slow' | 'balanced' | 'snappy';
export type EqualizerPlacement = 'outside' | 'inside' | 'off';
export type TextScale = 'normal' | 'large';
/**
 * Silhouette of the island.
 * Floating: capsule, micro, orb. Docked to the screen edge (flat on the anchored side): flush, tab, ledge.
 */
export type IslandShape = 'capsule' | 'flush' | 'micro' | 'orb' | 'tab' | 'ledge';
export type IslandMode = 'idle' | 'hover-peek' | 'expanded' | 'alert' | 'hidden';
export type ExpandedTab = 'overview' | 'clipboard' | 'tools' | 'launch';
export type AlertKind =
  | 'volume'
  | 'brightness'
  | 'power'
  | 'bluetooth'
  | 'wifi'
  | 'clipboard'
  | 'charging'
  | 'charged'
  | 'usb'
  | 'privacy';

/** Light running along the island's inner edge. */
export type RimLight = 'none' | 'accent' | 'prism' | 'lagoon' | 'ember' | 'glacier';
/** How the island opens: a smooth glide, a gentle spring, or a playful bounce. */
export type ExpandFeel = 'glide' | 'spring' | 'bouncy';

export interface GlassTuning {
  rim: RimLight;
  /** The rim light slowly circulates around the island. */
  rimMotion: boolean;
  rimWidth: number; // 1..3 px
  /** How solid the glass is (60..100 %). */
  glassOpacity: number;
  /** Extra size of the resting island (logical px). */
  idleWidthAdjust: number; // -24..48
  idleHeightAdjust: number; // -4..8
  expandedRadius: number; // 16..40
  expandFeel: ExpandFeel;
  /** A small sideways nudge when an alert arrives. */
  nudgeOnAlert: boolean;
  /** The rim light switches between presets by itself. */
  rimCycle: DynamicColorSettings;
}

export type IdleWidgetId = 'clock' | 'date' | 'battery' | 'network' | 'system';

export interface IdleWidgetSettings {
  enabled: boolean;
  items: IdleWidgetId[];
  rotateSec: number; // 3..30
  pinned: IdleWidgetId | 'none';
}

export type HourlyChime = 'off' | 'glow' | 'sweep';

export interface LiveInfoSettings {
  /** The network widget only joins the rotation above this speed. */
  netSpeedThresholdKBps: number;
  usbAlerts: boolean;
  /** Microphone / camera in-use marks on the island. */
  privacyIndicators: boolean;
  privacyAlerts: boolean;
  hourlyChime: HourlyChime;
}

/** An app installed on this PC; `icon` is an image data address, or empty. */
export interface InstalledApp {
  id: string;
  name: string;
  icon: string;
}

/** Accent colour that changes by itself: on a timer, with each song, or on the beat. */
/** Adapts the look and the effort to the screen and the PC. */
export interface DisplayTuningSettings {
  auto: boolean;
  panel: 'auto' | 'oled' | 'lcd';
  burnInGuard: boolean;
  saveBattery: boolean;
}

/** What the host knows about the island's screen and this PC. */
export interface DisplayProfile {
  panel: 'oled' | 'lcd' | 'unknown';
  /** Stated by the monitor, estimated from its black level, or not known. */
  panelSource: 'reported' | 'estimated' | 'none';
  isInternal: boolean;
  formFactor: 'laptop' | 'tablet' | 'desktop';
  refreshHz: number;
  maxNits: number;
  gamut: 'narrow' | 'srgb' | 'wide';
  sizeInches: number;
}

export interface DynamicColorSettings {
  enabled: boolean;
  mode: 'timed' | 'song' | 'beat';
  intervalSec: number; // 10..3600, for 'timed'
}

export interface MediaExtras {
  /** Horizontal swipe / Shift+wheel on the island skips tracks. */
  swipeToSkip: boolean;
  /** Previous / next buttons in the hover peek. */
  peekControls: boolean;
  /** Tint the glass with the album art's colour. */
  artGlow: boolean;
}

/** Animated fill styles for the charging card. */
export type ChargingScene = 'liquid' | 'cells' | 'ion' | 'trace' | 'spectrum' | 'comet';

/** Audio-reactive effects drawn around the island. */
export type VisualizerTemplate = 'off' | 'halo' | 'ripple' | 'skirt' | 'sparks' | 'waves';
export type VisualizerIntensity = 'subtle' | 'normal' | 'bold';

/** One effect, or 'random' for a different one each time. */
export type BurstStyle = 'wave' | 'edges' | 'echo' | 'skyline' | 'sweep' | 'sparks' | 'random';

/** The whole-screen effect on the heaviest beats. */
export interface BurstSettings {
  enabled: boolean;
  style: BurstStyle;
  frequency: 'rare' | 'balanced' | 'often';
}

export interface VisualizerSettings {
  template: VisualizerTemplate;
  intensity: VisualizerIntensity;
  /** React only while media is playing (otherwise to any system sound). */
  onlyWithMedia: boolean;
  /** The effect switches between templates by itself. */
  cycle: DynamicColorSettings;
  burst: BurstSettings;
}

export interface ChargingSettings {
  scene: ChargingScene;
  /** Show the charging card when the charger is plugged in. */
  card: boolean;
  timeToFull: boolean;
  fullAlert: boolean;
  /** Charge rate (W) and battery health on the card. */
  details: boolean;
  /** Use the next scene each time the charger is connected. */
  rotateScene: boolean;
}

/** The dancers of the music stage: dragons and anime heroes. */
export type StageCharacter =
  | 'inferno' | 'shadow' | 'azure' | 'jade'
  | 'ninja' | 'blade' | 'archer' | 'luna' | 'nova' | 'melody' | 'clover' | 'ren';

/** The dancers by the clock while music plays. */
export interface StageSettings {
  enabled: boolean;
  /** 'auto' picks one to match the song; 'random' brings changing line-ups. */
  character: StageCharacter | 'auto' | 'random';
  /** Who comes in random mode. */
  group: 'mix' | 'single' | 'duo' | 'trio' | 'team';
  /** When a random line-up changes. */
  change: 'beat' | 'song';
  size: 'small' | 'medium' | 'large';
}

/** How the clipboard history is laid out. */
export type ClipStyle = 'list' | 'cards' | 'compact';

export interface WidgetToggles {
  media: boolean;
  clockDate: boolean;
  batteryWifi: boolean;
  clipboard: boolean;
  tools: boolean;
}

export interface AlertToggles {
  volume: boolean;
  brightness: boolean;
  power: boolean;
  bluetooth: boolean;
}

export interface NotchSettings {
  version: number;
  theme: ThemePreference;
  blurIntensity: number; // 0..100
  accentColor: string; // hex #RRGGBB
  size: NotchSizePreset;
  islandShape: IslandShape;
  topOffsetPx: number; // 4..24
  monitorIndex: number; // 0-based
  autoHideFullscreen: boolean;
  expandMode: ExpandMode;
  hoverDelayMs: number; // 60..500
  motionSpeed: MotionSpeed;
  equalizerPlacement: EqualizerPlacement;
  immersiveGlow: boolean;
  textScale: TextScale;
  launchAtStartup: boolean;
  reducedMotion: boolean;
  timeFormat: TimeFormat;
  hotkey: string;
  scratchpad: string;
  widgets: WidgetToggles;
  alerts: AlertToggles;
  charging: ChargingSettings;
  visualizer: VisualizerSettings;
  glass: GlassTuning;
  idleWidgets: IdleWidgetSettings;
  liveInfo: LiveInfoSettings;
  /** Pinned apps, by their id in the Windows list of installed apps. */
  quickLaunch: string[];
  mediaExtras: MediaExtras;
  dynamicColor: DynamicColorSettings;
  displayTuning: DisplayTuningSettings;
  stage: StageSettings;
  clipStyle: ClipStyle;
}

export interface MediaState {
  hasMedia: boolean;
  isPlaying: boolean;
  title: string;
  artist: string;
  album: string;
  sourceApp: string;
  artworkDataUrl: string | null;
  positionSec: number;
  durationSec: number;
  canSeek: boolean;
  canNext: boolean;
  canPrev: boolean;
  /** The browser playing this shows its own Skip ad button right now. */
  adSkippable?: boolean;
}

export interface MonitorDescriptor {
  index: number;
  name: string;
  width: number;
  height: number;
  dpiScale: number;
  isPrimary: boolean;
}

export interface SystemTelemetry {
  hasBattery: boolean;
  batteryPercent: number;
  isCharging: boolean;
  isBatterySaver: boolean;
  /** Smoothed charge rate in watts; 0 when unknown or not charging. */
  chargeRateW?: number;
  /** Estimated minutes until full; -1 when unknown. */
  minutesToFull?: number;
  /** Full-charge capacity as % of design capacity; -1 when unknown. */
  batteryHealthPercent?: number;
  wifiAvailable: boolean;
  wifiRadioOn: boolean;
  wifiConnected: boolean;
  wifiSsid: string;
  wifiSignal: number; // 0..100
  bluetoothAvailable: boolean;
  bluetoothOn: boolean;
  volumePercent: number; // 0..100
  isMuted: boolean;
  supportsBrightness: boolean;
  brightnessPercent: number; // 0..100
  monitors: MonitorDescriptor[];
  isFullscreenBlocked: boolean;
  windowsTheme: EffectiveTheme;
  isWindows11: boolean;
  transparencyEnabled: boolean;
  /** Network throughput across adapters (bytes/s). */
  netDownBps?: number;
  netUpBps?: number;
  cpuPercent?: number;
  memoryPercent?: number;
  /** An app is using the microphone / camera right now. */
  micInUse?: boolean;
  micApp?: string;
  cameraInUse?: boolean;
  cameraApp?: string;
  display?: DisplayProfile;
}

export interface ClipboardItem {
  id: string;
  text: string;
  preview: string;
  copiedAt: number;
}

export interface LiveAlert {
  id: string;
  kind: AlertKind;
  title: string;
  subtitle?: string;
  valuePercent?: number;
  isPositive?: boolean;
  isMuted?: boolean;
  /** How long the alert stays up; defaults to 3s. */
  durationMs?: number;
  createdAt: number;
}

export interface NotchGeometryPayload {
  width: number;
  height: number;
  pillWidth: number;
  pillHeight: number;
  radius: number;
  /** Fixed native window size that fits every state; only the window region changes with the mode. */
  canvasWidth: number;
  canvasHeight: number;
  /** Flat (square) on the anchored screen edge with rounded corners only on the free side. */
  docked: boolean;
  /** Concave fillet ("ear") radius where a docked shape meets the screen edge; 0 = none. */
  earRadius: number;
  externalWings: boolean;
  /** Exact size of each external equalizer wing (logical px), so the native region can match it. */
  wingWidth: number;
  wingHeight: number;
  /** The visualizer may show now: collapsed island, and the media rule is satisfied. */
  visualizerActive: boolean;
  visible: boolean;
  interactive: boolean;
}

export interface AppSnapshot {
  settings: NotchSettings;
  media: MediaState;
  telemetry: SystemTelemetry;
  clipboardItems: ClipboardItem[];
  isPaused: boolean;
  configDir: string;
  appVersion: string;
}

export type HostCommand =
  | { type: 'ready' }
  | { type: 'charging:preview' }
  | { type: 'visualizer:previewBurst' }
  | { type: 'stage:preview' }
  | { type: 'app:launch'; app: string }
  | { type: 'apps:scan'; force: boolean }
  | { type: 'media:skipAd' }
  /** Move the island by logical pixels (joystick); done = the stick was let go, so save the spot. */
  | { type: 'island:nudge'; dx: number; dy: number; done: boolean }
  /** Glide the island to a spot: fractions 0..1 across and down the screen. */
  | { type: 'island:moveTo'; fx: number; fy: number }
  /** The accent the island shows right now (dynamic colours), so the visualizer matches; null = use the saved accent. */
  | { type: 'visualizer:accent'; color: string | null }
  | { type: 'media:playPause' }
  | { type: 'media:next' }
  | { type: 'media:prev' }
  | { type: 'media:seek'; positionSec: number }
  | { type: 'media:copyTrack' }
  | { type: 'volume:set'; percent: number }
  | { type: 'volume:toggleMute' }
  | { type: 'brightness:set'; percent: number }
  | { type: 'system:toggleWifi' }
  | { type: 'system:toggleBluetooth' }
  | { type: 'system:toggleWindowsTheme' }
  | { type: 'system:openSettingsPage'; page: 'wifi' | 'bluetooth' | 'display' | 'main' }
  | { type: 'settings:save'; settings: NotchSettings }
  | { type: 'settings:reset' }
  | { type: 'settings:open' }
  | { type: 'settings:close' }
  | { type: 'settings:openFolder' }
  | { type: 'clipboard:copy'; id: string; text: string }
  | { type: 'clipboard:delete'; id: string }
  | { type: 'clipboard:clear' }
  | { type: 'tools:snip' }
  | { type: 'scratchpad:save'; text: string }
  | { type: 'window:geometry'; geometry: NotchGeometryPayload }
  | { type: 'window:dragStart' }
  | { type: 'window:resetPosition' }
  | { type: 'app:togglePause' }
  | { type: 'app:quit' };

export type HostEvent =
  | { type: 'state:snapshot'; payload: AppSnapshot }
  | { type: 'media:update'; payload: MediaState }
  | { type: 'telemetry:update'; payload: SystemTelemetry }
  | { type: 'settings:update'; payload: NotchSettings }
  | { type: 'clipboard:update'; payload: ClipboardItem[] }
  | { type: 'alert:push'; payload: LiveAlert }
  | { type: 'audio:beat'; payload: null }
  | { type: 'apps:pinned'; payload: InstalledApp[] }
  | { type: 'apps:list'; payload: { apps: InstalledApp[] | null; scanning: boolean; failed: boolean } }
  | { type: 'ui:command'; payload: { action: 'toggleExpand' | 'collapse' | 'paused' | 'dragEnd' | 'dock'; value?: boolean } };
