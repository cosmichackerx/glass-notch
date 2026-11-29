import type {
  EffectiveTheme,
  IslandMode,
  NotchSizePreset,
  ThemePreference,
} from '../types/ipc';

export interface PillDimensions {
  width: number;
  height: number;
  radius: number;
}

export function clampNumber(value: number, min: number, max: number): number {
  if (!Number.isFinite(value)) return min;
  return Math.min(max, Math.max(min, value));
}

export function formatDuration(seconds: number): string {
  if (!Number.isFinite(seconds) || seconds < 0) return '0:00';
  const whole = Math.floor(seconds);
  const hours = Math.floor(whole / 3600);
  const mins = Math.floor((whole % 3600) / 60);
  const secs = whole % 60;
  if (hours > 0) {
    return `${hours}:${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
  }
  return `${mins}:${String(secs).padStart(2, '0')}`;
}

export function formatClock(date: Date, timeFormat: '12h' | '24h'): string {
  const hours24 = date.getHours();
  const minutes = String(date.getMinutes()).padStart(2, '0');
  if (timeFormat === '24h') {
    return `${String(hours24).padStart(2, '0')}:${minutes}`;
  }
  const suffix = hours24 >= 12 ? 'PM' : 'AM';
  const hours12 = hours24 % 12 === 0 ? 12 : hours24 % 12;
  return `${hours12}:${minutes} ${suffix}`;
}

export function formatDateBadge(date: Date): string {
  return date.toLocaleDateString('en-US', {
    weekday: 'short',
    month: 'short',
    day: 'numeric',
  });
}

export function formatFileSize(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 B';
  const units = ['B', 'KB', 'MB', 'GB'];
  let idx = 0;
  let value = bytes;
  while (value >= 1024 && idx < units.length - 1) {
    value /= 1024;
    idx += 1;
  }
  const formatted = idx === 0 ? String(Math.round(value)) : value.toFixed(value >= 10 ? 0 : 1);
  return `${formatted} ${units[idx] ?? 'B'}`;
}

export function resolveEffectiveTheme(
  preference: ThemePreference,
  windowsTheme: EffectiveTheme
): EffectiveTheme {
  return preference === 'auto' ? windowsTheme : preference;
}

export function getPillDimensions(
  size: NotchSizePreset,
  mode: IslandMode,
  hasMedia: boolean,
  hasTimer: boolean,
  hasTrayBadge: boolean
): PillDimensions {
  const scale = size === 'compact' ? 0.9 : size === 'large' ? 1.09 : 1;

  if (mode === 'hidden') {
    return { width: 140, height: 24, radius: 12 };
  }

  if (mode === 'expanded') {
    const w = Math.round(424 * scale);
    const h = Math.round(228 * (size === 'compact' ? 0.94 : size === 'large' ? 1.06 : 1));
    return { width: w, height: h, radius: 28 };
  }

  if (mode === 'alert') {
    return {
      width: Math.round(326 * scale),
      height: Math.round(48 * scale),
      radius: Math.round(24 * scale),
    };
  }

  if (mode === 'hover-peek') {
    return {
      width: Math.round((hasMedia ? 298 : 254) * scale),
      height: Math.round(40 * scale),
      radius: Math.round(20 * scale),
    };
  }

  // Idle state
  let baseWidth = 194;
  if (hasMedia) {
    baseWidth = 252;
  } else if (hasTimer) {
    baseWidth = 224;
  }
  if (hasTrayBadge && !hasMedia) {
    baseWidth += 22;
  }
  const height = Math.round((hasMedia ? 36 : 34) * scale);
  return {
    width: Math.round(baseWidth * scale),
    height,
    radius: Math.round(height / 2),
  };
}

export function hexToRgb(hex: string): { r: number; g: number; b: number } {
  const cleaned = hex.replace('#', '');
  if (!/^[0-9a-fA-F]{6}$/.test(cleaned)) {
    return { r: 56, g: 189, b: 248 };
  }
  return {
    r: parseInt(cleaned.slice(0, 2), 16),
    g: parseInt(cleaned.slice(2, 4), 16),
    b: parseInt(cleaned.slice(4, 6), 16),
  };
}
