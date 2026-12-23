import { motion } from 'framer-motion';
import type { ChargingScene as ChargingSceneId } from '../types/ipc';

interface ChargingSceneProps {
  scene: ChargingSceneId;
  /** 0..100 */
  percent: number;
  accent: string;
  /** false = a still frame (reduced motion, or a static thumbnail) */
  animate: boolean;
  height?: number;
  className?: string;
}

/** Mix a #RRGGBB colour toward white (amount > 0) or black (amount < 0). */
export function shade(hex: string, amount: number, alpha = 1): string {
  const n = Number.parseInt(hex.replace('#', ''), 16);
  const ch = [(n >> 16) & 255, (n >> 8) & 255, n & 255].map((c) =>
    Math.round(amount >= 0 ? c + (255 - c) * amount : c * (1 + amount))
  );
  return `rgba(${ch[0]}, ${ch[1]}, ${ch[2]}, ${alpha})`;
}

const loop = (duration: number, delay = 0, ease: 'linear' | 'easeInOut' | 'easeIn' = 'linear') => ({
  duration,
  delay,
  repeat: Infinity,
  ease,
});

/**
 * The charging bar. A dark glass track with the charge drawn in one of six original styles.
 * Everything inside is clipped to the filled part, so every scene reads the same percentage.
 */
export function ChargingScene({ scene, percent, accent, animate, height = 30, className = '' }: ChargingSceneProps) {
  const p = Math.max(0, Math.min(100, percent));
  const radius = height / 2;

  return (
    <div
      data-testid="charging-scene"
      data-scene={scene}
      className={`relative w-full overflow-hidden ${className}`}
      style={{
        height,
        borderRadius: radius,
        background: 'linear-gradient(180deg, rgba(255,255,255,0.05), rgba(255,255,255,0.09))',
        boxShadow: 'inset 0 0 0 1px rgba(255,255,255,0.08), inset 0 1px 6px rgba(0,0,0,0.45)',
      }}
    >
      {scene === 'cells' ? (
        <Cells percent={p} accent={accent} animate={animate} radius={radius} />
      ) : (
        <motion.div
          className="absolute inset-y-0 left-0 overflow-hidden"
          style={{ borderRadius: radius, minWidth: p > 0 ? height * 0.9 : 0 }}
          initial={false}
          animate={{ width: `${p}%` }}
          transition={{ type: 'spring', stiffness: 120, damping: 22 }}
        >
          {scene === 'liquid' && <Liquid accent={accent} animate={animate} height={height} />}
          {scene === 'ion' && <Ion accent={accent} animate={animate} />}
          {scene === 'trace' && <Trace accent={accent} animate={animate} />}
          {scene === 'spectrum' && <Spectrum accent={accent} animate={animate} />}
          {scene === 'comet' && <Comet accent={accent} animate={animate} />}
        </motion.div>
      )}
      {/* Glass sheen across the whole track */}
      <div
        className="pointer-events-none absolute inset-x-[6%] top-[10%] h-[26%] rounded-full"
        style={{ background: 'linear-gradient(180deg, rgba(255,255,255,0.22), rgba(255,255,255,0))' }}
      />
    </div>
  );
}

function Liquid({ accent, animate, height }: { accent: string; animate: boolean; height: number }) {
  const waveW = Math.max(8, height * 0.4);
  return (
    <>
      <div
        className="absolute inset-0"
        style={{ background: `linear-gradient(90deg, ${shade(accent, -0.45)}, ${accent} 70%, ${shade(accent, 0.3)})` }}
      />
      {/* Living meniscus: a vertical wave on the leading edge that keeps flowing */}
      <div className="absolute inset-y-0 right-0 overflow-hidden" style={{ width: waveW }}>
        <motion.svg
          viewBox="0 0 10 80"
          preserveAspectRatio="none"
          className="absolute left-0 w-full"
          style={{ height: '200%', top: '-100%' }}
          animate={animate ? { y: ['0%', '50%'] } : undefined}
          transition={loop(2.4)}
        >
          <path
            d="M0 0 C 10 5, 10 15, 5 20 S 0 35, 5 40 S 10 55, 5 60 S 0 75, 5 80 L 10 80 L 10 0 Z"
            fill={shade(accent, 0.55, 0.9)}
            transform="scale(-1,1) translate(-10,0)"
          />
        </motion.svg>
      </div>
      {/* Slow bubbles rising inside the liquid */}
      {[0.22, 0.48, 0.71].map((left, i) => (
        <motion.span
          key={i}
          className="absolute h-[18%] rounded-full"
          style={{ left: `${left * 100}%`, aspectRatio: '1 / 1', background: shade(accent, 0.7, 0.55), bottom: 0 }}
          animate={animate ? { y: ['40%', `-${height * 1.2}px`], opacity: [0, 0.9, 0] } : { opacity: 0 }}
          transition={loop(2.6 + i * 0.5, i * 0.7, 'easeIn')}
        />
      ))}
    </>
  );
}

function Cells({ percent, accent, animate, radius }: { percent: number; accent: string; animate: boolean; radius: number }) {
  const lit = Math.floor(percent / 10);
  const next = percent >= 100 ? -1 : lit;
  return (
    <div className="absolute inset-[3px] flex gap-[3px]">
      {Array.from({ length: 10 }, (_, i) => {
        const on = i < lit;
        const style = {
          borderTopLeftRadius: i === 0 ? radius : 3,
          borderBottomLeftRadius: i === 0 ? radius : 3,
          borderTopRightRadius: i === 9 ? radius : 3,
          borderBottomRightRadius: i === 9 ? radius : 3,
          background: on
            ? `linear-gradient(180deg, ${shade(accent, 0.25)}, ${shade(accent, -0.25)})`
            : 'rgba(255,255,255,0.06)',
        };
        return i === next ? (
          <motion.span
            key={i}
            className="block h-full flex-1"
            style={{ ...style, background: accent }}
            animate={animate ? { opacity: [0.15, 0.85, 0.15] } : { opacity: 0.5 }}
            transition={loop(1.6, 0, 'easeInOut')}
          />
        ) : (
          <span key={i} className="block h-full flex-1" style={style} />
        );
      })}
    </div>
  );
}

const ION_SPARKS = [
  { top: 22, dur: 1.5, delay: 0 },
  { top: 58, dur: 1.9, delay: 0.3 },
  { top: 38, dur: 1.3, delay: 0.75 },
  { top: 72, dur: 2.2, delay: 1.1 },
  { top: 30, dur: 1.7, delay: 1.4 },
  { top: 50, dur: 1.4, delay: 0.5 },
];

function Ion({ accent, animate }: { accent: string; animate: boolean }) {
  return (
    <>
      <div
        className="absolute inset-0"
        style={{ background: `linear-gradient(90deg, ${shade(accent, -0.6, 0.9)}, ${shade(accent, -0.2, 0.95)})` }}
      />
      {ION_SPARKS.map((s, i) => (
        <motion.span
          key={i}
          className="absolute h-[3px] w-[10px] rounded-full"
          style={{
            top: `${s.top}%`,
            background: `linear-gradient(90deg, transparent, ${shade(accent, 0.75)})`,
            boxShadow: `0 0 6px ${accent}`,
          }}
          initial={{ left: '-8%', opacity: 0 }}
          animate={animate ? { left: ['-8%', '100%'], opacity: [0, 1, 1, 0] } : { left: `${15 + i * 13}%`, opacity: 0.8 }}
          transition={animate ? loop(s.dur, s.delay, 'easeIn') : { duration: 0 }}
        />
      ))}
      {/* Charge front: where the sparks land */}
      <div
        className="absolute inset-y-[12%] right-[2px] w-[2px] rounded-full"
        style={{ background: shade(accent, 0.8), boxShadow: `0 0 8px 2px ${accent}` }}
      />
    </>
  );
}

function Trace({ accent, animate }: { accent: string; animate: boolean }) {
  // One heartbeat per 50 units, drawn twice so the strip can scroll seamlessly
  const beat = (o: number) => `L${o + 14} 15 L${o + 18} 6 L${o + 22} 24 L${o + 26} 11 L${o + 29} 15 L${o + 50} 15`;
  const path = `M0 15 ${[0, 50, 100, 150].map(beat).join(' ')}`;
  return (
    <>
      <div
        className="absolute inset-0"
        style={{ background: `linear-gradient(90deg, ${shade(accent, -0.55, 0.85)}, ${shade(accent, -0.15, 0.9)})` }}
      />
      <motion.svg
        viewBox="0 0 200 30"
        preserveAspectRatio="none"
        className="absolute inset-y-0 left-0 h-full"
        style={{ width: '200%' }}
        animate={animate ? { x: ['0%', '-50%'] } : undefined}
        transition={loop(2.2)}
      >
        <path d={path} fill="none" stroke={shade(accent, 0.7)} strokeWidth="1.6" vectorEffect="non-scaling-stroke" strokeLinejoin="round" />
      </motion.svg>
    </>
  );
}

const SPECTRUM_BARS = Array.from({ length: 28 }, (_, i) => ({
  peak: 0.45 + ((i * 37) % 11) / 20,
  dur: 0.9 + ((i * 53) % 7) / 10,
  delay: ((i * 29) % 9) / 12,
}));

function Spectrum({ accent, animate }: { accent: string; animate: boolean }) {
  return (
    <>
      <div className="absolute inset-0" style={{ background: shade(accent, -0.55, 0.55) }} />
      <div className="absolute inset-x-[4px] inset-y-[3px] flex items-end gap-[2px]">
        {SPECTRUM_BARS.map((b, i) => (
          <motion.span
            key={i}
            className="block h-full flex-1 rounded-[2px]"
            style={{ originY: 1, background: `linear-gradient(0deg, ${shade(accent, -0.15)}, ${shade(accent, 0.5)})` }}
            animate={animate ? { scaleY: [0.35, b.peak, 0.5, b.peak * 0.8, 0.35] } : { scaleY: b.peak * 0.85 }}
            transition={animate ? loop(b.dur, b.delay, 'easeInOut') : { duration: 0 }}
          />
        ))}
      </div>
    </>
  );
}

function Comet({ accent, animate }: { accent: string; animate: boolean }) {
  return (
    <>
      <div
        className="absolute inset-0"
        style={{ background: `linear-gradient(90deg, ${shade(accent, -0.6, 0.7)}, ${shade(accent, -0.3, 0.85)})` }}
      />
      <motion.div
        className="absolute inset-y-[18%] w-[55%]"
        style={{
          background: `linear-gradient(90deg, transparent, ${shade(accent, 0, 0.55)} 60%, ${shade(accent, 0.85)})`,
          borderRadius: 999,
        }}
        initial={{ left: '-55%' }}
        animate={animate ? { left: ['-55%', '100%'] } : { left: '40%' }}
        transition={animate ? loop(1.9, 0, 'easeIn') : { duration: 0 }}
      >
        <span
          className="absolute right-0 top-1/2 h-[120%] -translate-y-1/2 rounded-full"
          style={{ aspectRatio: '1 / 1', background: '#fff', boxShadow: `0 0 10px 3px ${accent}` }}
        />
      </motion.div>
    </>
  );
}
