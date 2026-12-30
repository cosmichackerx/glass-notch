import type { CSSProperties } from 'react';
import type { MotionSpeed } from '../types/ipc';

interface AudioEqualizerProps {
  isPlaying: boolean;
  accentColor: string;
  reducedMotion: boolean;
  motionSpeed?: MotionSpeed;
  size?: 'sm' | 'md';
}

const BAR_HEIGHTS = [
  ['35%', '95%', '50%', '80%', '35%'],
  ['75%', '35%', '100%', '45%', '75%'],
  ['45%', '85%', '40%', '95%', '45%'],
  ['90%', '40%', '75%', '35%', '90%'],
];

const STATIC_HEIGHTS = ['45%', '82%', '62%', '38%'];

function getBarCycleSec(speed: MotionSpeed): number {
  if (speed === 'snappy') return 0.95;
  if (speed === 'balanced') return 1.3;
  return 1.75;
}

/** The heights a bar passes through, for the gn-eq-bar animation. */
function barStops(heights: readonly string[]): CSSProperties {
  const stops = heights.slice(0, 4).map((h, i) => [`--b${i}`, String(parseFloat(h) / 100)]);
  return Object.fromEntries(stops) as CSSProperties;
}

export function AudioEqualizer({
  isPlaying,
  accentColor,
  reducedMotion,
  motionSpeed = 'slow',
  size = 'sm',
}: AudioEqualizerProps) {
  const heightPx = size === 'sm' ? 14 : 18;
  const barWidth = size === 'sm' ? 2.5 : 3;
  const cycle = getBarCycleSec(motionSpeed);

  return (
    <div className="flex items-end gap-[2px]" style={{ height: heightPx }} aria-hidden="true">
      {BAR_HEIGHTS.map((keyframes, idx) => {
        if (!isPlaying || reducedMotion) {
          return (
            <span
              key={idx}
              className="rounded-full transition-all duration-300"
              style={{
                width: barWidth,
                height: isPlaying ? STATIC_HEIGHTS[idx] : '26%',
                backgroundColor: accentColor,
                opacity: isPlaying ? 0.92 : 0.45,
              }}
            />
          );
        }

        return (
          <span
            key={idx}
            className="gn-eq-bar h-full origin-bottom rounded-full"
            style={{
              ...barStops(keyframes),
              width: barWidth,
              backgroundColor: accentColor,
              animationDuration: `${cycle}s`,
            }}
          />
        );
      })}
    </div>
  );
}

interface ExternalEqualizerWingProps {
  side: 'left' | 'right';
  isPlaying: boolean;
  accentColor: string;
  reducedMotion: boolean;
  motionSpeed: MotionSpeed;
  isDarkSurface: boolean;
  /** Exact size in logical px; the native window region is cut to match it. */
  width?: number;
  height?: number;
}

const LEFT_WING_KEYFRAMES = [
  ['26%', '58%', '32%', '48%', '26%'],
  ['44%', '82%', '40%', '74%', '44%'],
  ['58%', '100%', '52%', '90%', '58%'],
  ['48%', '86%', '46%', '76%', '48%'],
  ['32%', '66%', '36%', '54%', '32%'],
];

const WING_STATIC_LEFT = ['34%', '56%', '78%', '64%', '42%'];

export function ExternalEqualizerWing({
  side,
  isPlaying,
  accentColor,
  reducedMotion,
  motionSpeed,
  isDarkSurface,
  width = 36,
  height = 26,
}: ExternalEqualizerWingProps) {
  const bars = side === 'left' ? LEFT_WING_KEYFRAMES : [...LEFT_WING_KEYFRAMES].reverse();
  const staticHeights = side === 'left' ? WING_STATIC_LEFT : [...WING_STATIC_LEFT].reverse();
  const cycle = getBarCycleSec(motionSpeed);

  return (
    <div
      data-testid={`external-eq-${side}`}
      aria-hidden="true"
      // Near-opaque body: the native window cut-out sits 1px inside this, so no desktop shows through
      className="pointer-events-none flex items-center justify-center gap-[3px] rounded-full px-1.5 transition-opacity duration-300"
      style={{
        width,
        height,
        background: isDarkSurface
          ? 'linear-gradient(180deg, rgba(22,28,40,0.97), rgba(9,12,19,0.97))'
          : 'linear-gradient(180deg, rgba(255,255,255,0.97), rgba(236,241,248,0.97))',
        boxShadow: isDarkSurface
          ? `inset 0 0 0 1px rgba(255,255,255,0.14)${isPlaying ? `, inset 0 0 10px ${accentColor}30` : ''}`
          : 'inset 0 0 0 1px rgba(15,23,42,0.12)',
      }}
    >
      {bars.map((keyframes, idx) => {
        if (!isPlaying || reducedMotion) {
          return (
            <span
              key={idx}
              className="w-[3px] rounded-full transition-all duration-300"
              style={{
                height: isPlaying ? staticHeights[idx] : '26%',
                backgroundColor: accentColor,
                opacity: isPlaying ? 0.98 : 0.52,
              }}
            />
          );
        }

        return (
          <span
            key={idx}
            className="gn-eq-bar h-full w-[3px] rounded-full"
            style={{
              ...barStops(keyframes),
              boxShadow: `0 0 8px ${accentColor}AA`,
              backgroundColor: accentColor,
              animationDuration: `${cycle}s`,
            }}
          />
        );
      })}
    </div>
  );
}
