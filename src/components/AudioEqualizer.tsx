import { motion } from 'framer-motion';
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
          <motion.span
            key={idx}
            className="rounded-full"
            style={{
              width: barWidth,
              backgroundColor: accentColor,
            }}
            animate={{ height: keyframes }}
            transition={{
              duration: cycle + idx * 0.18,
              repeat: Infinity,
              ease: 'easeInOut',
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
}: ExternalEqualizerWingProps) {
  const bars = side === 'left' ? LEFT_WING_KEYFRAMES : [...LEFT_WING_KEYFRAMES].reverse();
  const staticHeights = side === 'left' ? WING_STATIC_LEFT : [...WING_STATIC_LEFT].reverse();
  const cycle = getBarCycleSec(motionSpeed);

  return (
    <div
      data-testid={`external-eq-${side}`}
      aria-hidden="true"
      className={`pointer-events-none flex h-[26px] w-[36px] items-center justify-center gap-[3px] rounded-full px-1.5 backdrop-blur-md transition-opacity duration-300 ${
        isDarkSurface
          ? 'bg-slate-950/75 ring-1 ring-white/20'
          : 'bg-white/85 ring-1 ring-slate-900/15'
      }`}
      style={{
        boxShadow: isPlaying
          ? `0 6px 16px rgba(0,0,0,0.40), 0 0 14px ${accentColor}48`
          : '0 4px 12px rgba(0,0,0,0.26)',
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
          <motion.span
            key={idx}
            className="w-[3px] rounded-full"
            style={{
              backgroundColor: accentColor,
              boxShadow: `0 0 8px ${accentColor}AA`,
            }}
            animate={{ height: keyframes }}
            transition={{
              duration: cycle + idx * 0.16,
              repeat: Infinity,
              ease: 'easeInOut',
            }}
          />
        );
      })}
    </div>
  );
}
