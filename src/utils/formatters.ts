import type {
  EffectiveTheme,
  EqualizerPlacement,
  IslandMode,
  MotionSpeed,
  NotchSizePreset,
  ResolvedThemeId,
  ThemePreference,
} from '../types/ipc';

export interface PillDimensions {
  width: number;
  height: number;
  pillWidth: number;
  pillHeight: number;
  radius: number;
  externalWings: boolean;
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

export function resolveThemeId(
  preference: ThemePreference,
  windowsTheme: EffectiveTheme
): ResolvedThemeId {
  if (preference === 'auto') {
    return windowsTheme;
  }
  return preference;
}

export function resolveEffectiveTheme(
  preference: ThemePreference,
  windowsTheme: EffectiveTheme
): EffectiveTheme {
  const resolved = resolveThemeId(preference, windowsTheme);
  return resolved === 'light' ? 'light' : 'dark';
}

export function getMotionSpring(speed: MotionSpeed, isAlert: boolean) {
  if (speed === 'snappy') {
    return isAlert
      ? { type: 'spring' as const, stiffness: 430, damping: 30, mass: 0.85 }
      : { type: 'spring' as const, stiffness: 360, damping: 30, mass: 0.9 };
  }
  if (speed === 'balanced') {
    return isAlert
      ? { type: 'spring' as const, stiffness: 280, damping: 27, mass: 0.95 }
      : { type: 'spring' as const, stiffness: 240, damping: 27, mass: 1.0 };
  }
  // Default 'slow': silky, unhurried Dynamic Island morph
  return isAlert
    ? { type: 'spring' as const, stiffness: 190, damping: 25, mass: 1.1 }
    : { type: 'spring' as const, stiffness: 155, damping: 24, mass: 1.2 };
}

export function getMotionDurationSec(speed: MotionSpeed): number {
  if (speed === 'snappy') return 0.16;
  if (speed === 'balanced') return 0.25;
  return 0.38;
}

export function getCollapseGraceMs(speed: MotionSpeed): number {
  if (speed === 'snappy') return 260;
  if (speed === 'balanced') return 360;
  return 480;
}

export function getPillDimensions(
  size: NotchSizePreset,
  mode: IslandMode,
  hasMedia: boolean,
  hasTrayBadge: boolean,
  equalizerPlacement: EqualizerPlacement = 'outside'
): PillDimensions {
  const scale = size === 'compact' ? 0.9 : size === 'large' ? 1.1 : 1;

  if (mode === 'hidden') {
    return {
      width: 140,
      height: 24,
      pillWidth: 140,
      pillHeight: 24,
      radius: 12,
      externalWings: false,
    };
  }

  if (mode === 'expanded') {
    const w = Math.round(448 * scale);
    const h = Math.round(244 * (size === 'compact' ? 0.94 : size === 'large' ? 1.06 : 1));
    return {
      width: w,
      height: h,
      pillWidth: w,
      pillHeight: h,
      radius: 28,
      externalWings: false,
    };
  }

  if (mode === 'alert') {
    const w = Math.round(330 * scale);
    const h = Math.round(48 * scale);
    return {
      width: w,
      height: h,
      pillWidth: w,
      pillHeight: h,
      radius: Math.round(h / 2),
      externalWings: false,
    };
  }

  const showWings = hasMedia && equalizerPlacement === 'outside';
  const wingSpan = showWings ? Math.round(84 * scale) : 0;

  if (mode === 'hover-peek') {
    const pillW = Math.round((hasMedia ? 296 : 254) * scale);
    const pillH = Math.round(40 * scale);
    return {
      width: pillW + wingSpan,
      height: pillH,
      pillWidth: pillW,
      pillHeight: pillH,
      radius: Math.round(pillH / 2),
      externalWings: showWings,
    };
  }

  // Idle state
  let baseWidth = 194;
  if (hasMedia) {
    baseWidth = equalizerPlacement === 'outside' ? 236 : 258;
  } else if (hasTrayBadge) {
    baseWidth = 216;
  }

  const pillW = Math.round(baseWidth * scale);
  const pillH = Math.round((hasMedia ? 36 : 34) * scale);
  return {
    width: pillW + wingSpan,
    height: pillH,
    pillWidth: pillW,
    pillHeight: pillH,
    radius: Math.round(pillH / 2),
    externalWings: showWings,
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
