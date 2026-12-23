import type {
  ChargingScene,
  ExpandFeel,
  HourlyChime,
  IdleWidgetId,
  IslandShape,
  QuickLaunchId,
  RimLight,
  NotchSettings,
  ResolvedThemeId,
  ThemePreference,
  BurstStyle,
  VisualizerIntensity,
  VisualizerTemplate,
} from '../types/ipc';
import { clampNumber } from './formatters';

export interface AccentPreset {
  name: string;
  hex: string;
}

export interface ThemeOption {
  id: ThemePreference;
  label: string;
  description: string;
  swatch: string;
  isDarkBase: boolean;
}

export const ACCENT_PRESETS: readonly AccentPreset[] = [
  { name: 'Glacier Blue', hex: '#38BDF8' },
  { name: 'Aurora Violet', hex: '#A78BFA' },
  { name: 'Emerald Pulse', hex: '#34D399' },
  { name: 'Amber Gold', hex: '#FBBF24' },
  { name: 'Rose Quartz', hex: '#FB7185' },
  { name: 'Silver Frost', hex: '#E2E8F0' },
] as const;

export const THEME_OPTIONS: readonly ThemeOption[] = [
  { id: 'dark', label: 'Obsidian', description: 'Smoked dark', swatch: '#0e121c', isDarkBase: true },
  { id: 'light', label: 'Porcelain', description: 'Frosted light', swatch: '#eef3fb', isDarkBase: false },
  { id: 'aurora', label: 'Aurora', description: 'Cosmic indigo', swatch: '#181838', isDarkBase: true },
  { id: 'emerald-mist', label: 'Emerald', description: 'Forest glass', swatch: '#0c2420', isDarkBase: true },
  { id: 'crimson-velvet', label: 'Velvet', description: 'Plum rose', swatch: '#281221', isDarkBase: true },
  { id: 'high-contrast', label: 'Contrast', description: '2px high-rim', swatch: '#050507', isDarkBase: true },
  { id: 'auto', label: 'Windows Auto', description: 'Matches OS', swatch: '#334155', isDarkBase: true },
] as const;

export interface IslandShapeOption {
  id: IslandShape;
  label: string;
  description: string;
}

export const ISLAND_SHAPE_OPTIONS: readonly IslandShapeOption[] = [
  { id: 'capsule', label: 'Floating Capsule', description: 'Free-floating glass pill' },
  { id: 'flush', label: 'Flush Notch', description: 'Fused to the edge with soft fillets' },
  { id: 'micro', label: 'Micro Capsule', description: 'Slim pill, just time & status' },
  { id: 'orb', label: 'Orb', description: 'A single glowing ring at rest' },
  { id: 'tab', label: 'Drop Tab', description: 'Small rounded tab off the edge' },
  { id: 'ledge', label: 'Wide Ledge', description: 'Broad flat shelf along the edge' },
] as const;

export const VALID_ISLAND_SHAPES: readonly IslandShape[] = ISLAND_SHAPE_OPTIONS.map((o) => o.id);

export const VALID_THEMES: readonly ThemePreference[] = [
  'dark',
  'light',
  'auto',
  'aurora',
  'emerald-mist',
  'crimson-velvet',
  'high-contrast',
];

export const DEFAULT_SETTINGS: NotchSettings = {
  version: 3,
  theme: 'dark',
  blurIntensity: 78,
  accentColor: '#38BDF8',
  size: 'standard',
  islandShape: 'capsule',
  topOffsetPx: 8,
  monitorIndex: 0,
  autoHideFullscreen: true,
  expandMode: 'hover-and-click',
  hoverDelayMs: 220,
  motionSpeed: 'slow',
  equalizerPlacement: 'outside',
  immersiveGlow: true,
  textScale: 'normal',
  launchAtStartup: false,
  reducedMotion: false,
  timeFormat: '24h',
  hotkey: 'Ctrl+Alt+N',
  scratchpad: '',
  widgets: {
    media: true,
    clockDate: true,
    batteryWifi: true,
    clipboard: true,
    tools: true,
  },
  alerts: {
    volume: true,
    brightness: true,
    power: true,
    bluetooth: true,
  },
  charging: {
    scene: 'liquid',
    card: true,
    timeToFull: true,
    fullAlert: true,
    details: true,
    rotateScene: false,
  },
  visualizer: {
    template: 'halo',
    intensity: 'normal',
    onlyWithMedia: true,
    cycle: { enabled: false, mode: 'timed', intervalSec: 60 },
    burst: { enabled: false, style: 'wave', frequency: 'balanced' },
  },
  glass: {
    rim: 'accent',
    rimMotion: true,
    rimWidth: 1,
    glassOpacity: 88,
    idleWidthAdjust: 0,
    idleHeightAdjust: 0,
    expandedRadius: 28,
    expandFeel: 'spring',
    nudgeOnAlert: true,
    rimCycle: { enabled: false, mode: 'timed', intervalSec: 60 },
  },
  idleWidgets: {
    enabled: true,
    // Battery already sits on the right of the island, so it isn't in the default rotation
    items: ['clock', 'date', 'network'],
    rotateSec: 6,
    pinned: 'none',
  },
  liveInfo: {
    netSpeedThresholdKBps: 64,
    usbAlerts: true,
    privacyIndicators: true,
    privacyAlerts: true,
    hourlyChime: 'glow',
  },
  quickLaunch: ['explorer', 'calculator', 'terminal', 'settings'],
  mediaExtras: {
    swipeToSkip: true,
    peekControls: true,
    artGlow: true,
  },
  displayTuning: { auto: true, panel: 'auto', burnInGuard: true, saveBattery: true },
  dynamicColor: {
    enabled: false,
    mode: 'timed',
    intervalSec: 60,
  },
};

export interface RimLightOption {
  id: RimLight;
  label: string;
  /** Colour stops of the rim (empty = the accent colour). */
  stops: string[];
}

/** Our own rim palette; "accent" follows the chosen accent colour. */
export const RIM_LIGHT_OPTIONS: readonly RimLightOption[] = [
  { id: 'none', label: 'Plain', stops: [] },
  { id: 'accent', label: 'Accent', stops: [] },
  { id: 'prism', label: 'Prism', stops: ['#F472B6', '#FBBF24', '#4ADE80', '#22D3EE', '#818CF8', '#F472B6'] },
  { id: 'lagoon', label: 'Lagoon', stops: ['#0EA5E9', '#2DD4BF', '#A3E635', '#2DD4BF', '#0EA5E9'] },
  { id: 'ember', label: 'Ember', stops: ['#F43F5E', '#FB923C', '#FDE047', '#FB923C', '#F43F5E'] },
  { id: 'glacier', label: 'Glacier', stops: ['#E0F2FE', '#93C5FD', '#C4B5FD', '#93C5FD', '#E0F2FE'] },
] as const;

export interface IdleWidgetOption {
  id: IdleWidgetId;
  label: string;
}

export const IDLE_WIDGET_OPTIONS: readonly IdleWidgetOption[] = [
  { id: 'clock', label: 'Clock' },
  { id: 'date', label: 'Date' },
  { id: 'battery', label: 'Battery' },
  { id: 'network', label: 'Net speed' },
  { id: 'system', label: 'CPU & RAM' },
] as const;

export interface QuickLaunchOption {
  id: QuickLaunchId;
  label: string;
}

/** The fixed set the host knows how to open; nothing else can be launched from the island. */
export const QUICK_LAUNCH_OPTIONS: readonly QuickLaunchOption[] = [
  { id: 'explorer', label: 'Files' },
  { id: 'calculator', label: 'Calculator' },
  { id: 'notepad', label: 'Notepad' },
  { id: 'terminal', label: 'Terminal' },
  { id: 'settings', label: 'Settings' },
  { id: 'taskmgr', label: 'Task Manager' },
  { id: 'paint', label: 'Paint' },
  { id: 'camera', label: 'Camera' },
  { id: 'spotify', label: 'Spotify' },
] as const;

const VALID_RIMS: readonly RimLight[] = RIM_LIGHT_OPTIONS.map((o) => o.id);
const VALID_IDLE_WIDGETS: readonly IdleWidgetId[] = IDLE_WIDGET_OPTIONS.map((o) => o.id);
const VALID_QUICK_LAUNCH: readonly QuickLaunchId[] = QUICK_LAUNCH_OPTIONS.map((o) => o.id);

function cloneDefaults(): NotchSettings {
  return {
    ...DEFAULT_SETTINGS,
    widgets: { ...DEFAULT_SETTINGS.widgets },
    alerts: { ...DEFAULT_SETTINGS.alerts },
    charging: { ...DEFAULT_SETTINGS.charging },
    visualizer: { ...DEFAULT_SETTINGS.visualizer, cycle: { ...DEFAULT_SETTINGS.visualizer.cycle }, burst: { ...DEFAULT_SETTINGS.visualizer.burst } },
    glass: { ...DEFAULT_SETTINGS.glass, rimCycle: { ...DEFAULT_SETTINGS.glass.rimCycle } },
    idleWidgets: { ...DEFAULT_SETTINGS.idleWidgets, items: [...DEFAULT_SETTINGS.idleWidgets.items] },
    liveInfo: { ...DEFAULT_SETTINGS.liveInfo },
    quickLaunch: [...DEFAULT_SETTINGS.quickLaunch],
    mediaExtras: { ...DEFAULT_SETTINGS.mediaExtras },
    dynamicColor: { ...DEFAULT_SETTINGS.dynamicColor },
    displayTuning: { ...DEFAULT_SETTINGS.displayTuning },
  };
}

function normalizeIdleWidgets(input: Partial<NotchSettings['idleWidgets']> | undefined): NotchSettings['idleWidgets'] {
  const d = DEFAULT_SETTINGS.idleWidgets;
  const raw = Array.isArray(input?.items) ? input.items : d.items;
  const items = raw.filter((id, i) => VALID_IDLE_WIDGETS.includes(id) && raw.indexOf(id) === i);
  const finalItems: IdleWidgetId[] = items.length > 0 ? items : ['clock'];
  const pinned = input?.pinned && input.pinned !== 'none' && finalItems.includes(input.pinned) ? input.pinned : 'none';
  return {
    enabled: input?.enabled ?? d.enabled,
    items: finalItems,
    rotateSec: Math.round(clampNumber(input?.rotateSec ?? d.rotateSec, 3, 30)),
    pinned,
  };
}

export interface VisualizerTemplateOption {
  id: VisualizerTemplate;
  label: string;
  description: string;
}

/** Our own effect set, all drawn in the accent colour and driven by the real audio spectrum. */
export const VISUALIZER_TEMPLATE_OPTIONS: readonly VisualizerTemplateOption[] = [
  { id: 'halo', label: 'Halo Pulse', description: 'A glow that breathes with the bass' },
  { id: 'ripple', label: 'Bass Ripples', description: 'Rings push outward on every kick' },
  { id: 'skirt', label: 'Spectrum Skirt', description: 'Bars hang from the island, bass in the middle' },
  { id: 'sparks', label: 'Orbit Sparks', description: 'Sparks fly off the edge on beats' },
  { id: 'waves', label: 'Side Waves', description: 'Sound waves flowing out both sides' },
  { id: 'off', label: 'Off', description: 'No effect around the island' },
] as const;

const VALID_VISUALIZER_TEMPLATES: readonly VisualizerTemplate[] = VISUALIZER_TEMPLATE_OPTIONS.map((o) => o.id);

export interface ChargingSceneOption {
  id: ChargingScene;
  label: string;
  description: string;
}

/** Our own scene set: each is a different way of drawing energy flowing into the glass. */
export const CHARGING_SCENE_OPTIONS: readonly ChargingSceneOption[] = [
  { id: 'liquid', label: 'Liquid Glass', description: 'Accent liquid with a living meniscus' },
  { id: 'cells', label: 'Cell Stack', description: 'Ten cells, the next one breathing' },
  { id: 'ion', label: 'Ion Stream', description: 'Sparks drifting into the charge' },
  { id: 'trace', label: 'Pulse Trace', description: 'A heartbeat line across the fill' },
  { id: 'spectrum', label: 'Spectrum', description: 'The fill dances like the equalizer' },
  { id: 'comet', label: 'Comet Tail', description: 'A bright head sweeping to the edge' },
] as const;

export const VALID_CHARGING_SCENES: readonly ChargingScene[] = CHARGING_SCENE_OPTIONS.map((o) => o.id);

export function normalizeHexColor(value: string, fallback = '#38BDF8'): string {
  const trimmed = value.trim();
  if (/^#[0-9a-fA-F]{6}$/.test(trimmed)) {
    return trimmed.toUpperCase();
  }
  return fallback;
}

export function isLightThemeId(theme: ResolvedThemeId): boolean {
  return theme === 'light';
}

export function normalizeSettings(input: Partial<NotchSettings> | null | undefined): NotchSettings {
  if (!input) return cloneDefaults();

  const theme = VALID_THEMES.includes(input.theme as ThemePreference)
    ? (input.theme as ThemePreference)
    : DEFAULT_SETTINGS.theme;
  const size = input.size === 'compact' || input.size === 'standard' || input.size === 'large' ? input.size : DEFAULT_SETTINGS.size;
  const expandMode =
    input.expandMode === 'click-only' || input.expandMode === 'hover-and-click'
      ? input.expandMode
      : DEFAULT_SETTINGS.expandMode;
  const timeFormat = input.timeFormat === '12h' || input.timeFormat === '24h' ? input.timeFormat : DEFAULT_SETTINGS.timeFormat;
  const motionSpeed =
    input.motionSpeed === 'slow' || input.motionSpeed === 'balanced' || input.motionSpeed === 'snappy'
      ? input.motionSpeed
      : DEFAULT_SETTINGS.motionSpeed;
  const equalizerPlacement =
    input.equalizerPlacement === 'outside' || input.equalizerPlacement === 'inside' || input.equalizerPlacement === 'off'
      ? input.equalizerPlacement
      : DEFAULT_SETTINGS.equalizerPlacement;
  const textScale = input.textScale === 'large' || input.textScale === 'normal' ? input.textScale : DEFAULT_SETTINGS.textScale;

  return {
    version: 3,
    theme,
    blurIntensity: Math.round(clampNumber(input.blurIntensity ?? DEFAULT_SETTINGS.blurIntensity, 0, 100)),
    accentColor: normalizeHexColor(input.accentColor ?? DEFAULT_SETTINGS.accentColor),
    size,
    islandShape: VALID_ISLAND_SHAPES.includes(input.islandShape as IslandShape)
      ? (input.islandShape as IslandShape)
      : DEFAULT_SETTINGS.islandShape,
    topOffsetPx: Math.round(clampNumber(input.topOffsetPx ?? DEFAULT_SETTINGS.topOffsetPx, 4, 24)),
    monitorIndex: Math.max(0, Math.floor(input.monitorIndex ?? DEFAULT_SETTINGS.monitorIndex)),
    autoHideFullscreen: input.autoHideFullscreen ?? DEFAULT_SETTINGS.autoHideFullscreen,
    expandMode,
    hoverDelayMs: Math.round(clampNumber(input.hoverDelayMs ?? DEFAULT_SETTINGS.hoverDelayMs, 60, 500)),
    motionSpeed,
    equalizerPlacement,
    immersiveGlow: input.immersiveGlow ?? DEFAULT_SETTINGS.immersiveGlow,
    textScale,
    launchAtStartup: input.launchAtStartup ?? DEFAULT_SETTINGS.launchAtStartup,
    reducedMotion: input.reducedMotion ?? DEFAULT_SETTINGS.reducedMotion,
    timeFormat,
    hotkey: input.hotkey && input.hotkey.trim().length > 0 ? input.hotkey.trim() : DEFAULT_SETTINGS.hotkey,
    scratchpad: typeof input.scratchpad === 'string' ? input.scratchpad.slice(0, 2000) : '',
    widgets: {
      media: input.widgets?.media ?? DEFAULT_SETTINGS.widgets.media,
      clockDate: input.widgets?.clockDate ?? DEFAULT_SETTINGS.widgets.clockDate,
      batteryWifi: input.widgets?.batteryWifi ?? DEFAULT_SETTINGS.widgets.batteryWifi,
      clipboard: input.widgets?.clipboard ?? DEFAULT_SETTINGS.widgets.clipboard,
      tools: input.widgets?.tools ?? DEFAULT_SETTINGS.widgets.tools,
    },
    alerts: {
      volume: input.alerts?.volume ?? DEFAULT_SETTINGS.alerts.volume,
      brightness: input.alerts?.brightness ?? DEFAULT_SETTINGS.alerts.brightness,
      power: input.alerts?.power ?? DEFAULT_SETTINGS.alerts.power,
      bluetooth: input.alerts?.bluetooth ?? DEFAULT_SETTINGS.alerts.bluetooth,
    },
    charging: {
      scene: VALID_CHARGING_SCENES.includes(input.charging?.scene as ChargingScene)
        ? (input.charging?.scene as ChargingScene)
        : DEFAULT_SETTINGS.charging.scene,
      card: input.charging?.card ?? DEFAULT_SETTINGS.charging.card,
      timeToFull: input.charging?.timeToFull ?? DEFAULT_SETTINGS.charging.timeToFull,
      fullAlert: input.charging?.fullAlert ?? DEFAULT_SETTINGS.charging.fullAlert,
      details: input.charging?.details ?? DEFAULT_SETTINGS.charging.details,
      rotateScene: input.charging?.rotateScene ?? false,
    },
    visualizer: {
      template: VALID_VISUALIZER_TEMPLATES.includes(input.visualizer?.template as VisualizerTemplate)
        ? (input.visualizer?.template as VisualizerTemplate)
        : DEFAULT_SETTINGS.visualizer.template,
      intensity: (['subtle', 'normal', 'bold'] as const).includes(input.visualizer?.intensity as VisualizerIntensity)
        ? (input.visualizer?.intensity as VisualizerIntensity)
        : DEFAULT_SETTINGS.visualizer.intensity,
      onlyWithMedia: input.visualizer?.onlyWithMedia ?? DEFAULT_SETTINGS.visualizer.onlyWithMedia,
      cycle: normalizeSchedule(input.visualizer?.cycle),
      burst: normalizeBurst(input.visualizer?.burst),
    },
    glass: {
      rim: VALID_RIMS.includes(input.glass?.rim as RimLight) ? (input.glass?.rim as RimLight) : DEFAULT_SETTINGS.glass.rim,
      rimMotion: input.glass?.rimMotion ?? DEFAULT_SETTINGS.glass.rimMotion,
      rimWidth: Math.round(clampNumber(input.glass?.rimWidth ?? DEFAULT_SETTINGS.glass.rimWidth, 1, 3)),
      glassOpacity: Math.round(clampNumber(input.glass?.glassOpacity ?? DEFAULT_SETTINGS.glass.glassOpacity, 60, 100)),
      idleWidthAdjust: Math.round(clampNumber(input.glass?.idleWidthAdjust ?? 0, -24, 48)),
      idleHeightAdjust: Math.round(clampNumber(input.glass?.idleHeightAdjust ?? 0, -4, 8)),
      expandedRadius: Math.round(clampNumber(input.glass?.expandedRadius ?? DEFAULT_SETTINGS.glass.expandedRadius, 16, 40)),
      expandFeel: (['glide', 'spring', 'bouncy'] as const).includes(input.glass?.expandFeel as ExpandFeel)
        ? (input.glass?.expandFeel as ExpandFeel)
        : DEFAULT_SETTINGS.glass.expandFeel,
      nudgeOnAlert: input.glass?.nudgeOnAlert ?? DEFAULT_SETTINGS.glass.nudgeOnAlert,
      rimCycle: normalizeSchedule(input.glass?.rimCycle),
    },
    idleWidgets: normalizeIdleWidgets(input.idleWidgets),
    liveInfo: {
      netSpeedThresholdKBps: Math.round(
        clampNumber(input.liveInfo?.netSpeedThresholdKBps ?? DEFAULT_SETTINGS.liveInfo.netSpeedThresholdKBps, 0, 10240)
      ),
      usbAlerts: input.liveInfo?.usbAlerts ?? DEFAULT_SETTINGS.liveInfo.usbAlerts,
      privacyIndicators: input.liveInfo?.privacyIndicators ?? DEFAULT_SETTINGS.liveInfo.privacyIndicators,
      privacyAlerts: input.liveInfo?.privacyAlerts ?? DEFAULT_SETTINGS.liveInfo.privacyAlerts,
      hourlyChime: (['off', 'glow', 'sweep'] as const).includes(input.liveInfo?.hourlyChime as HourlyChime)
        ? (input.liveInfo?.hourlyChime as HourlyChime)
        : DEFAULT_SETTINGS.liveInfo.hourlyChime,
    },
    quickLaunch: (Array.isArray(input.quickLaunch) ? input.quickLaunch : DEFAULT_SETTINGS.quickLaunch)
      .filter((id, i, all) => VALID_QUICK_LAUNCH.includes(id) && all.indexOf(id) === i)
      .slice(0, 8),
    mediaExtras: {
      swipeToSkip: input.mediaExtras?.swipeToSkip ?? DEFAULT_SETTINGS.mediaExtras.swipeToSkip,
      peekControls: input.mediaExtras?.peekControls ?? DEFAULT_SETTINGS.mediaExtras.peekControls,
      artGlow: input.mediaExtras?.artGlow ?? DEFAULT_SETTINGS.mediaExtras.artGlow,
    },
    dynamicColor: normalizeSchedule(input.dynamicColor),
    displayTuning: {
      auto: input.displayTuning?.auto ?? DEFAULT_SETTINGS.displayTuning.auto,
      panel: (['auto', 'oled', 'lcd'] as const).find((p) => p === input.displayTuning?.panel) ?? 'auto',
      burnInGuard: input.displayTuning?.burnInGuard ?? DEFAULT_SETTINGS.displayTuning.burnInGuard,
      saveBattery: input.displayTuning?.saveBattery ?? DEFAULT_SETTINGS.displayTuning.saveBattery,
    },
  };
}

export const BURST_STYLE_OPTIONS: readonly { id: BurstStyle; label: string; description: string }[] = [
  { id: 'random', label: 'Surprise me', description: 'A different effect each time, never the same twice in a row' },
  { id: 'wave', label: 'Screen wave', description: 'A soft wave of light rolls out from the island' },
  { id: 'edges', label: 'Edge thump', description: 'The screen edges glow in two quick pulses' },
  { id: 'echo', label: 'Echo rings', description: 'Fine rings follow each other across the screen' },
  { id: 'skyline', label: 'Skyline', description: 'The song\u2019s spectrum rises from the bottom of the screen' },
  { id: 'sweep', label: 'Light sweep', description: 'A slanted sheet of light glides across' },
  { id: 'sparks', label: 'Spark shower', description: 'Glowing sparks fly from the island over the whole screen' },
];

function normalizeBurst(input: Partial<NotchSettings['visualizer']['burst']> | undefined): NotchSettings['visualizer']['burst'] {
  return {
    enabled: input?.enabled ?? false,
    style: BURST_STYLE_OPTIONS.find((o) => o.id === input?.style)?.id ?? 'wave',
    frequency: (['rare', 'balanced', 'often'] as const).find((f) => f === input?.frequency) ?? 'balanced',
  };
}

function normalizeSchedule(input: Partial<NotchSettings['dynamicColor']> | undefined): NotchSettings['dynamicColor'] {
  return {
    enabled: input?.enabled ?? false,
    mode: (['timed', 'song', 'beat'] as const).includes(input?.mode as 'timed') ? (input?.mode as 'timed' | 'song' | 'beat') : 'timed',
    intervalSec: Math.round(clampNumber(input?.intervalSec ?? 60, 10, 3600)),
  };
}
