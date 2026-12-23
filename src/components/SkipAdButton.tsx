import { motion } from 'framer-motion';
import { FastForward } from 'lucide-react';

interface SkipAdButtonProps {
  accentColor: string;
  reducedMotion: boolean;
  compact?: boolean;
  onSkip: (e: React.MouseEvent) => void;
}

/** Presses the site's own "Skip ad" button; shown only while the site offers one. */
export function SkipAdButton({ accentColor, reducedMotion, compact = false, onSkip }: SkipAdButtonProps) {
  return (
    <motion.button
      type="button"
      aria-label="Skip ad"
      initial={reducedMotion ? false : { opacity: 0, scale: 0.8, x: 6 }}
      animate={{ opacity: 1, scale: 1, x: 0 }}
      transition={{ type: 'spring', stiffness: 420, damping: 26 }}
      onClick={onSkip}
      className={`flex shrink-0 items-center gap-1 rounded-full font-semibold whitespace-nowrap text-white shadow-sm transition-transform hover:scale-[1.04] active:scale-95 ${
        compact ? 'px-2 py-0.5 text-[10px]' : 'px-3 py-1 text-[11px]'
      }`}
      style={{ backgroundColor: accentColor, boxShadow: `0 0 12px ${accentColor}66` }}
    >
      <FastForward className={compact ? 'h-3 w-3' : 'h-3.5 w-3.5'} fill="currentColor" />
      Skip ad
    </motion.button>
  );
}
