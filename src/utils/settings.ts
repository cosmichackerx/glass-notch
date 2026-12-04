import type { NotchSettings, ResolvedThemeId, ThemePreference } from '../types/ipc';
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
  version: 2,
  theme: 'dark',
  blurIntensity: 78,
  accentColor: '#38BDF8',
  size: 'standard',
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
    quickTray: true,
    clipboard: true,
    tools: true,
  },
  alerts: {
    volume: true,
    brightness: true,
    power: true,
    bluetooth: true,
    trayDrop: true,
  },
};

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
  if (!input) {
    return {
      ...DEFAULT_SETTINGS,
      widgets: { ...DEFAULT_SETTINGS.widgets },
      alerts: { ...DEFAULT_SETTINGS.alerts },
    };
  }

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
    version: 2,
    theme,
    blurIntensity: Math.round(clampNumber(input.blurIntensity ?? DEFAULT_SETTINGS.blurIntensity, 0, 100)),
    accentColor: normalizeHexColor(input.accentColor ?? DEFAULT_SETTINGS.accentColor),
    size,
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
      quickTray: input.widgets?.quickTray ?? DEFAULT_SETTINGS.widgets.quickTray,
      clipboard: input.widgets?.clipboard ?? DEFAULT_SETTINGS.widgets.clipboard,
      tools: input.widgets?.tools ?? DEFAULT_SETTINGS.widgets.tools,
    },
    alerts: {
      volume: input.alerts?.volume ?? DEFAULT_SETTINGS.alerts.volume,
      brightness: input.alerts?.brightness ?? DEFAULT_SETTINGS.alerts.brightness,
      power: input.alerts?.power ?? DEFAULT_SETTINGS.alerts.power,
      bluetooth: input.alerts?.bluetooth ?? DEFAULT_SETTINGS.alerts.bluetooth,
      trayDrop: input.alerts?.trayDrop ?? DEFAULT_SETTINGS.alerts.trayDrop,
    },
  };
}
