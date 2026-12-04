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
export type IslandMode = 'idle' | 'hover-peek' | 'expanded' | 'alert' | 'hidden';
export type ExpandedTab = 'overview' | 'tray' | 'clipboard' | 'tools';
export type AlertKind = 'volume' | 'brightness' | 'power' | 'bluetooth' | 'tray-drop' | 'clipboard';

export interface WidgetToggles {
  media: boolean;
  clockDate: boolean;
  batteryWifi: boolean;
  quickTray: boolean;
  clipboard: boolean;
  tools: boolean;
}

export interface AlertToggles {
  volume: boolean;
  brightness: boolean;
  power: boolean;
  bluetooth: boolean;
  trayDrop: boolean;
}

export interface NotchSettings {
  version: number;
  theme: ThemePreference;
  blurIntensity: number; // 0..100
  accentColor: string; // hex #RRGGBB
  size: NotchSizePreset;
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
  wifiConnected: boolean;
  wifiSsid: string;
  wifiSignal: number; // 0..100
  volumePercent: number; // 0..100
  isMuted: boolean;
  supportsBrightness: boolean;
  brightnessPercent: number; // 0..100
  monitors: MonitorDescriptor[];
  isFullscreenBlocked: boolean;
  windowsTheme: EffectiveTheme;
  isWindows11: boolean;
  transparencyEnabled: boolean;
}

export interface TrayFileItem {
  id: string;
  name: string;
  path: string;
  sizeBytes: number;
  extension: string;
  addedAt: number;
  iconDataUrl: string | null;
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
  createdAt: number;
}

export interface NotchGeometryPayload {
  width: number;
  height: number;
  pillWidth: number;
  pillHeight: number;
  radius: number;
  externalWings: boolean;
  visible: boolean;
  interactive: boolean;
}

export interface AppSnapshot {
  settings: NotchSettings;
  media: MediaState;
  telemetry: SystemTelemetry;
  trayItems: TrayFileItem[];
  clipboardItems: ClipboardItem[];
  isPaused: boolean;
  configDir: string;
  appVersion: string;
}

export type HostCommand =
  | { type: 'ready' }
  | { type: 'media:playPause' }
  | { type: 'media:next' }
  | { type: 'media:prev' }
  | { type: 'media:seek'; positionSec: number }
  | { type: 'media:copyTrack' }
  | { type: 'volume:set'; percent: number }
  | { type: 'volume:toggleMute' }
  | { type: 'brightness:set'; percent: number }
  | { type: 'settings:save'; settings: NotchSettings }
  | { type: 'settings:reset' }
  | { type: 'settings:open' }
  | { type: 'settings:close' }
  | { type: 'settings:openFolder' }
  | { type: 'tray:removeItem'; id: string }
  | { type: 'tray:clear' }
  | { type: 'tray:openItem'; path: string }
  | { type: 'tray:startDrag'; paths: string[] }
  | { type: 'clipboard:copy'; id: string; text: string }
  | { type: 'clipboard:delete'; id: string }
  | { type: 'clipboard:clear' }
  | { type: 'tools:snip' }
  | { type: 'scratchpad:save'; text: string }
  | { type: 'window:geometry'; geometry: NotchGeometryPayload }
  | { type: 'app:togglePause' }
  | { type: 'app:quit' };

export type HostEvent =
  | { type: 'state:snapshot'; payload: AppSnapshot }
  | { type: 'media:update'; payload: MediaState }
  | { type: 'telemetry:update'; payload: SystemTelemetry }
  | { type: 'settings:update'; payload: NotchSettings }
  | { type: 'tray:update'; payload: TrayFileItem[] }
  | { type: 'clipboard:update'; payload: ClipboardItem[] }
  | { type: 'alert:push'; payload: LiveAlert }
  | { type: 'ui:command'; payload: { action: 'toggleExpand' | 'collapse' | 'expandTray' | 'paused'; value?: boolean } };
