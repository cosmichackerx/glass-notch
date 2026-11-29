import type { NotchSettings } from '../types/ipc';
import { clampNumber } from './formatters';

export interface AccentPreset {
  name: string;
  hex: string;
}

export const ACCENT_PRESETS: readonly AccentPreset[] = [
  { name: 'Glacier Blue', hex: '#38BDF8' },
  { name: 'Aurora Violet', hex: '#A78BFA' },
  { name: 'Emerald Pulse', hex: '#34D399' },
  { name: 'Amber Gold', hex: '#FBBF24' },
  { name: 'Rose Quartz', hex: '#FB7185' },
  { name: 'Silver Frost', hex: '#E2E8F0' },
] as const;

export const DEFAULT_SETTINGS: NotchSettings = {
  version: 1,
  theme: 'dark',
  blurIntensity: 78,
  accentColor: '#38BDF8',
  size: 'standard',
  topOffsetPx: 8,
  monitorIndex: 0,
  autoHideFullscreen: true,
  expandMode: 'hover-and-click',
  hoverDelayMs: 140,
  launchAtStartup: false,
  reducedMotion: false,
  timeFormat: '24h',
  hotkey: 'Ctrl+Alt+N',
  widgets: {
    media: true,
    clockDate: true,
    batteryWifi: true,
    quickTray: true,
    utilities: true,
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

export function normalizeSettings(input: Partial<NotchSettings> | null | undefined): NotchSettings {
  if (!input) return { ...DEFAULT_SETTINGS, widgets: { ...DEFAULT_SETTINGS.widgets }, alerts: { ...DEFAULT_SETTINGS.alerts } };

  const theme = input.theme === 'light' || input.theme === 'auto' || input.theme === 'dark' ? input.theme : DEFAULT_SETTINGS.theme;
  const size = input.size === 'compact' || input.size === 'standard' || input.size === 'large' ? input.size : DEFAULT_SETTINGS.size;
  const expandMode =
    input.expandMode === 'click-only' || input.expandMode === 'hover-and-click'
      ? input.expandMode
      : DEFAULT_SETTINGS.expandMode;
  const timeFormat = input.timeFormat === '12h' || input.timeFormat === '24h' ? input.timeFormat : DEFAULT_SETTINGS.timeFormat;

  return {
    version: 1,
    theme,
    blurIntensity: Math.round(clampNumber(input.blurIntensity ?? DEFAULT_SETTINGS.blurIntensity, 0, 100)),
    accentColor: normalizeHexColor(input.accentColor ?? DEFAULT_SETTINGS.accentColor),
    size,
    topOffsetPx: Math.round(clampNumber(input.topOffsetPx ?? DEFAULT_SETTINGS.topOffsetPx, 4, 24)),
    monitorIndex: Math.max(0, Math.floor(input.monitorIndex ?? DEFAULT_SETTINGS.monitorIndex)),
    autoHideFullscreen: input.autoHideFullscreen ?? DEFAULT_SETTINGS.autoHideFullscreen,
    expandMode,
    hoverDelayMs: Math.round(clampNumber(input.hoverDelayMs ?? DEFAULT_SETTINGS.hoverDelayMs, 60, 400)),
    launchAtStartup: input.launchAtStartup ?? DEFAULT_SETTINGS.launchAtStartup,
    reducedMotion: input.reducedMotion ?? DEFAULT_SETTINGS.reducedMotion,
    timeFormat,
    hotkey: input.hotkey && input.hotkey.trim().length > 0 ? input.hotkey.trim() : DEFAULT_SETTINGS.hotkey,
    widgets: {
      media: input.widgets?.media ?? DEFAULT_SETTINGS.widgets.media,
      clockDate: input.widgets?.clockDate ?? DEFAULT_SETTINGS.widgets.clockDate,
      batteryWifi: input.widgets?.batteryWifi ?? DEFAULT_SETTINGS.widgets.batteryWifi,
      quickTray: input.widgets?.quickTray ?? DEFAULT_SETTINGS.widgets.quickTray,
      utilities: input.widgets?.utilities ?? DEFAULT_SETTINGS.widgets.utilities,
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
