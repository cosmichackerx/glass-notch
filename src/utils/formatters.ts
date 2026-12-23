import type {
  EffectiveTheme,
  EqualizerPlacement,
  ExpandFeel,
  GlassTuning,
  IslandMode,
  IslandShape,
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
  /** Flat on the anchored screen edge (only the free side's corners are rounded). */
  docked: boolean;
  /** Concave fillet radius where a docked shape meets the edge; included in `width`. */
  earRadius: number;
  /** External equalizer wing size and its gap to the pill (logical px); drawn and cut out at exactly this. */
  wingWidth: number;
  wingHeight: number;
  wingGap: number;
}

type BaseDimensions = Omit<PillDimensions, 'wingWidth' | 'wingHeight' | 'wingGap'>;

/** Wing size scales with the size preset, so the drawn wing and its reserved space always agree. */
export function getWingMetrics(size: NotchSizePreset): Pick<PillDimensions, 'wingWidth' | 'wingHeight' | 'wingGap'> {
  const s = sizeScale(size);
  return { wingWidth: Math.round(36 * s), wingHeight: Math.round(26 * s), wingGap: Math.round(8 * s) };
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
  return isAlert
    ? { type: 'spring' as const, stiffness: 190, damping: 25, mass: 1.1 }
    : { type: 'spring' as const, stiffness: 155, damping: 24, mass: 1.2 };
}

/** The spring the island opens and closes with, shaped by the chosen feel. */
export function getExpandSpring(speed: MotionSpeed, feel: ExpandFeel, isAlert: boolean) {
  const base = getMotionSpring(speed, isAlert);
  if (feel === 'glide') return { ...base, damping: base.damping * 1.6 };
  if (feel === 'bouncy') return { ...base, damping: base.damping * 0.55, stiffness: base.stiffness * 1.15 };
  return base;
}

export function getMotionDurationSec(speed: MotionSpeed): number {
  if (speed === 'snappy') return 0.16;
  if (speed === 'balanced') return 0.25;
  return 0.36;
}

export function getCollapseGraceMs(speed: MotionSpeed): number {
  if (speed === 'snappy') return 260;
  if (speed === 'balanced') return 360;
  return 480;
}

/** standard = one-line alert; card = charging card with details row; card-compact = without it. */
export type AlertLayout = 'standard' | 'card' | 'card-compact';

const DOCKED_SHAPES: ReadonlySet<IslandShape> = new Set<IslandShape>(['flush', 'tab', 'ledge']);

export function isDockedShape(shape: IslandShape): boolean {
  return DOCKED_SHAPES.has(shape);
}

/** Shapes whose resting state is too small for the full idle readout (media title, battery, Wi-Fi). */
export function isMinimalIdleShape(shape: IslandShape): boolean {
  return shape === 'micro' || shape === 'orb' || shape === 'tab';
}

function sizeScale(size: NotchSizePreset): number {
  return size === 'compact' ? 0.9 : size === 'large' ? 1.1 : 1;
}

/**
 * Island geometry for a mode and shape. `width`/`height` are the full visible footprint the native
 * window region must cover (pill + external wings + docked-edge fillets); `pillWidth`/`pillHeight`
 * are the glass surface itself.
 */
export function getPillDimensions(
  size: NotchSizePreset,
  mode: IslandMode,
  hasMedia: boolean,
  equalizerPlacement: EqualizerPlacement = 'outside',
  shape: IslandShape = 'capsule',
  alertLayout: AlertLayout = 'standard',
  tuning?: Pick<GlassTuning, 'idleWidthAdjust' | 'idleHeightAdjust' | 'expandedRadius'>
): PillDimensions {
  const scale = sizeScale(size);
  const docked = isDockedShape(shape);
  const earRadius = shape === 'flush' ? Math.round(10 * scale) : shape === 'tab' ? Math.round(7 * scale) : 0;
  let d: BaseDimensions = getCapsuleDimensions(size, mode, hasMedia, equalizerPlacement);

  if (mode === 'alert' && alertLayout !== 'standard') {
    // The charging card: room for the header, the scene bar and (optionally) the details row
    const w = Math.round(344 * scale);
    const h = Math.round((alertLayout === 'card' ? 114 : 92) * scale);
    d = { width: w, height: h, pillWidth: w, pillHeight: h, radius: Math.round(26 * scale), externalWings: false, docked: false, earRadius: 0 };
  }

  if (mode === 'idle') {
    const sized = (pillW: number, pillH: number, radius: number): BaseDimensions => ({
      width: pillW,
      height: pillH,
      pillWidth: pillW,
      pillHeight: pillH,
      radius,
      externalWings: false,
      docked: false,
      earRadius: 0,
    });
    if (shape === 'micro') {
      const h = Math.round(28 * scale);
      d = sized(Math.round(132 * scale), h, Math.round(h / 2));
    } else if (shape === 'orb') {
      // Big enough for the carousel's "12:45" readout inside the circle
      const s = Math.round(34 * scale);
      d = sized(s, s, Math.round(s / 2));
    } else if (shape === 'tab') {
      d = sized(Math.round(92 * scale), Math.round(28 * scale), Math.round(14 * scale));
    } else if (shape === 'ledge') {
      const pillW = Math.round((hasMedia ? 400 : 360) * scale);
      const wingSpan = d.width - d.pillWidth;
      d = { ...d, width: pillW + wingSpan, pillWidth: pillW, height: Math.round(32 * scale), pillHeight: Math.round(32 * scale), radius: Math.round(12 * scale) };
    }
  }

  if (mode === 'hover-peek' && shape === 'orb') {
    // The orb stays an orb while hovered (a touch larger) so its readouts can be scrolled with the wheel
    const s = Math.round(40 * scale);
    d = { width: s, height: s, pillWidth: s, pillHeight: s, radius: Math.round(s / 2), externalWings: false, docked: false, earRadius: 0 };
  }

  if (tuning && mode === 'expanded') {
    d = { ...d, radius: tuning.expandedRadius };
  }

  // The resting island's own size, fine-tuned in Settings (the orb only follows the height)
  if (tuning && mode === 'idle' && (tuning.idleWidthAdjust !== 0 || tuning.idleHeightAdjust !== 0)) {
    const dw = shape === 'orb' ? tuning.idleHeightAdjust : tuning.idleWidthAdjust;
    const pillW = Math.max(28, d.pillWidth + dw);
    const pillH = Math.max(22, d.pillHeight + tuning.idleHeightAdjust);
    const wasRound = d.radius === Math.round(d.pillHeight / 2);
    d = {
      ...d,
      width: d.width - d.pillWidth + pillW,
      pillWidth: pillW,
      height: pillH,
      pillHeight: pillH,
      radius: wasRound ? Math.round(pillH / 2) : Math.min(d.radius, Math.round(pillH / 2)),
    };
  }

  const wing = getWingMetrics(size);
  if (mode === 'hidden') return { ...d, docked, earRadius, ...wing };
  return { ...d, width: d.width + earRadius * 2, docked, earRadius, ...wing };
}

function getCapsuleDimensions(
  size: NotchSizePreset,
  mode: IslandMode,
  hasMedia: boolean,
  equalizerPlacement: EqualizerPlacement
): BaseDimensions {
  const scale = sizeScale(size);
  const flat = { docked: false, earRadius: 0 };

  if (mode === 'hidden') {
    return {
      width: 140,
      height: 24,
      pillWidth: 140,
      pillHeight: 24,
      radius: 12,
      externalWings: false,
      ...flat,
    };
  }

  if (mode === 'expanded') {
    const w = Math.round(448 * scale);
    const h = Math.round(272 * (size === 'compact' ? 0.94 : size === 'large' ? 1.06 : 1));
    return {
      width: w,
      height: h,
      pillWidth: w,
      pillHeight: h,
      radius: 28,
      externalWings: false,
      ...flat,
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
      ...flat,
    };
  }

  const showWings = hasMedia && equalizerPlacement === 'outside';
  const wing = getWingMetrics(size);
  const wingSpan = showWings ? 2 * (wing.wingWidth + wing.wingGap) : 0;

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
      ...flat,
    };
  }

  // Idle state
  const baseWidth = hasMedia ? (equalizerPlacement === 'outside' ? 236 : 258) : 194;
  const pillW = Math.round(baseWidth * scale);
  const pillH = Math.round((hasMedia ? 36 : 34) * scale);
  return {
    width: pillW + wingSpan,
    height: pillH,
    pillWidth: pillW,
    pillHeight: pillH,
    radius: Math.round(pillH / 2),
    externalWings: showWings,
    ...flat,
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
