import { motion } from 'framer-motion';

interface AudioEqualizerProps {
  isPlaying: boolean;
  accentColor: string;
  reducedMotion: boolean;
  size?: 'sm' | 'md';
}

const BAR_HEIGHTS = [
  ['35%', '95%', '50%', '80%', '35%'],
  ['75%', '35%', '100%', '45%', '75%'],
  ['45%', '85%', '40%', '95%', '45%'],
  ['90%', '40%', '75%', '35%', '90%'],
];

const STATIC_HEIGHTS = ['45%', '82%', '62%', '38%'];

export function AudioEqualizer({ isPlaying, accentColor, reducedMotion, size = 'sm' }: AudioEqualizerProps) {
  const heightPx = size === 'sm' ? 14 : 18;
  const barWidth = size === 'sm' ? 2.5 : 3;

  return (
    <div
      className="flex items-end gap-[2px]"
      style={{ height: heightPx }}
      aria-hidden="true"
    >
      {BAR_HEIGHTS.map((keyframes, idx) => {
        if (!isPlaying || reducedMotion) {
          return (
            <span
              key={idx}
              className="rounded-full transition-all duration-200"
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
              duration: 0.95 + idx * 0.14,
              repeat: Infinity,
              ease: 'easeInOut',
            }}
          />
        );
      })}
    </div>
  );
}
