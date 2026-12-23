import { AnimatePresence, motion } from 'framer-motion';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { MediaState, NotchSettings, SystemTelemetry } from '../types/ipc';
import { formatClock } from '../utils/formatters';

export type OrbItem = 'ring' | 'time' | 'battery' | 'media';

/** How long each readout stays before the orb scrolls to the next one. */
export const ORB_DWELL_MS = 3600;
/** Minimum gap between wheel steps so one flick of a trackpad doesn't skip several items. */
const WHEEL_STEP_MS = 260;

interface OrbCarouselProps {
  settings: NotchSettings;
  telemetry: SystemTelemetry;
  media: MediaState;
  now: Date;
  batteryColor: string;
}

/** Items the orb can show right now, in display order. */
export function getOrbItems(settings: NotchSettings, telemetry: SystemTelemetry, media: MediaState): OrbItem[] {
  const items: OrbItem[] = ['ring', 'time'];
  if (settings.widgets.batteryWifi && telemetry.hasBattery) items.push('battery');
  if (settings.widgets.media && media.hasMedia && media.isPlaying) items.push('media');
  return items;
}

/** Hours:minutes only; the orb has no room for an AM/PM suffix. */
function shortClock(now: Date, format: NotchSettings['timeFormat']): string {
  return formatClock(now, format).replace(/\s*[AP]\.?M\.?$/i, '');
}

/**
 * The Orb's resting readout: a small vertical carousel that scrolls between the accent ring, the time,
 * battery and a live music meter. It advances on its own and can be scrolled with the mouse wheel.
 */
export function OrbCarousel({ settings, telemetry, media, now, batteryColor }: OrbCarouselProps) {
  const accent = settings.accentColor;
  const reduced = settings.reducedMotion;
  const items = useMemo(() => getOrbItems(settings, telemetry, media), [settings, telemetry, media]);
  const [index, setIndex] = useState(0);
  const [direction, setDirection] = useState<1 | -1>(1);
  const [tick, setTick] = useState(0); // bumped on manual scroll to restart the dwell timer
  const lastWheelRef = useRef(0);

  const safeIndex = index % items.length;
  const item = items[safeIndex] ?? 'ring';

  const step = useCallback(
    (dir: 1 | -1) => {
      setDirection(dir);
      setIndex((i) => (i % items.length + dir + items.length) % items.length);
    },
    [items.length]
  );

  // Auto-advance (paused with reduced motion; wheel still works)
  useEffect(() => {
    if (reduced || items.length < 2) return;
    const id = window.setTimeout(() => step(1), ORB_DWELL_MS);
    return () => window.clearTimeout(id);
  }, [reduced, items.length, safeIndex, tick, step]);

  const handleWheel = (e: React.WheelEvent) => {
    if (items.length < 2 || Math.abs(e.deltaY) < 1) return;
    const t = performance.now();
    if (t - lastWheelRef.current < WHEEL_STEP_MS) return;
    lastWheelRef.current = t;
    step(e.deltaY > 0 ? 1 : -1);
    setTick((n) => n + 1);
  };

  const variants = {
    enter: (dir: number) => (reduced ? { opacity: 0 } : { y: dir > 0 ? '70%' : '-70%', opacity: 0, filter: 'blur(2px)' }),
    center: { y: '0%', opacity: 1, filter: 'blur(0px)' },
    exit: (dir: number) => (reduced ? { opacity: 0 } : { y: dir > 0 ? '-70%' : '70%', opacity: 0, filter: 'blur(2px)' }),
  };

  return (
    <div
      data-testid="idle-orb"
      data-orb-item={item}
      onWheel={handleWheel}
      className="relative h-full w-full overflow-hidden rounded-full"
    >
      <AnimatePresence initial={false} custom={direction} mode="popLayout">
        <motion.div
          key={item}
          custom={direction}
          variants={variants}
          initial="enter"
          animate="center"
          exit="exit"
          transition={{ type: 'spring', stiffness: 260, damping: 28, mass: 0.7 }}
          // Absolutely centred in the circle so every readout sits on the exact middle
          className="absolute inset-0 flex items-center justify-center"
        >
          <OrbFace item={item} accent={accent} now={now} settings={settings} telemetry={telemetry} batteryColor={batteryColor} reduced={reduced} />
        </motion.div>
      </AnimatePresence>
    </div>
  );
}

interface OrbFaceProps {
  item: OrbItem;
  accent: string;
  now: Date;
  settings: NotchSettings;
  telemetry: SystemTelemetry;
  batteryColor: string;
  reduced: boolean;
}

function OrbFace({ item, accent, now, settings, telemetry, batteryColor, reduced }: OrbFaceProps) {
  switch (item) {
    case 'ring':
      return (
        <span
          aria-hidden="true"
          className="block rounded-full"
          style={{
            width: '54%',
            aspectRatio: '1 / 1',
            border: `2px solid ${accent}`,
            boxShadow: `0 0 10px ${accent}, inset 0 0 6px ${accent}66`,
          }}
        />
      );
    case 'time':
      return (
        <span className="tabular-nums text-[9.5px] font-semibold leading-none tracking-[-0.03em]">
          {shortClock(now, settings.timeFormat)}
        </span>
      );
    case 'battery':
      return (
        <span className="tabular-nums text-[10px] font-bold leading-none" style={{ color: batteryColor }}>
          {telemetry.batteryPercent}
          <span className="text-[7px] font-semibold opacity-80">%</span>
        </span>
      );
    case 'media':
      return (
        <span aria-label="Music playing" className="flex h-[38%] items-end gap-[2px]">
          {[0.55, 1, 0.7].map((peak, i) => (
            <motion.span
              key={i}
              className="block w-[2.5px] rounded-full"
              style={{ backgroundColor: accent, height: '100%', originY: 1 }}
              animate={reduced ? { scaleY: peak } : { scaleY: [0.3, peak, 0.45, peak * 0.85, 0.3] }}
              transition={reduced ? { duration: 0 } : { duration: 1.1, repeat: Infinity, delay: i * 0.16, ease: 'easeInOut' }}
            />
          ))}
        </span>
      );
  }
}
