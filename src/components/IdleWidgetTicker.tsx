import { useEffect, useMemo, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { ArrowDown, ArrowUp, BatteryCharging, Battery, CalendarDays, Cpu } from 'lucide-react';
import type { IdleWidgetId, NotchSettings, SystemTelemetry } from '../types/ipc';
import { formatClock } from '../utils/formatters';

/** "842 KB/s", "2.4 MB/s" */
export function formatRate(bytesPerSec: number): string {
  const kb = bytesPerSec / 1024;
  if (kb < 1000) return `${Math.max(0, Math.round(kb))} KB/s`;
  const mb = kb / 1024;
  return `${mb >= 10 ? Math.round(mb) : mb.toFixed(1)} MB/s`;
}

/** The widgets that have something to show right now, in the user's order. */
export function availableIdleWidgets(settings: NotchSettings, telemetry: SystemTelemetry): IdleWidgetId[] {
  const thresholdBps = settings.liveInfo.netSpeedThresholdKBps * 1024;
  const net = Math.max(telemetry.netDownBps ?? 0, telemetry.netUpBps ?? 0);
  return settings.idleWidgets.items.filter((id) => {
    if (id === 'battery') return telemetry.hasBattery;
    if (id === 'network') return net >= thresholdBps && net > 0;
    if (id === 'system') return typeof telemetry.cpuPercent === 'number';
    return true;
  });
}

interface IdleWidgetTickerProps {
  settings: NotchSettings;
  telemetry: SystemTelemetry;
  now: Date;
  batteryColor: string;
  compact?: boolean;
}

/** One small readout at a time, sliding to the next every few seconds. */
export function IdleWidgetTicker({ settings, telemetry, now, batteryColor, compact = false }: IdleWidgetTickerProps) {
  const items = useMemo(() => availableIdleWidgets(settings, telemetry), [settings, telemetry]);
  const pinned = settings.idleWidgets.pinned;
  const [current, setCurrent] = useState<IdleWidgetId>(() =>
    pinned !== 'none' && items.includes(pinned) ? pinned : items[0] ?? 'clock'
  );

  // Advance on a timer; if the shown widget stops being available (e.g. the network went quiet), move on
  useEffect(() => {
    if (!items.includes(current)) {
      setCurrent(items[0] ?? 'clock');
      return;
    }
    if (items.length < 2) return;
    const id = window.setTimeout(() => {
      const i = items.indexOf(current);
      setCurrent(items[(i + 1) % items.length] ?? 'clock');
    }, settings.idleWidgets.rotateSec * 1000);
    return () => window.clearTimeout(id);
  }, [current, items, settings.idleWidgets.rotateSec]);

  const text = compact ? 'text-[11px]' : settings.textScale === 'large' ? 'text-[13px]' : 'text-[12px]';
  const small = compact ? 'h-3 w-3' : 'h-3.5 w-3.5';

  const render = (id: IdleWidgetId) => {
    switch (id) {
      case 'date':
        return (
          <span className="flex items-center gap-1">
            <CalendarDays className={`${small} opacity-70`} />
            {now.toLocaleDateString(undefined, { weekday: 'short', day: 'numeric', month: 'short' })}
          </span>
        );
      case 'battery':
        return (
          <span className="flex items-center gap-1" style={{ color: batteryColor }}>
            {telemetry.isCharging ? <BatteryCharging className={small} /> : <Battery className={small} />}
            {telemetry.batteryPercent}%
          </span>
        );
      case 'network':
        return (
          <span className="flex items-center gap-1">
            <ArrowDown className={small}style={{ color: settings.accentColor }} />
            {formatRate(telemetry.netDownBps ?? 0)}
            {!compact && (
              <>
                <ArrowUp className={`${small} ml-0.5 opacity-60`} />
                <span className="opacity-70">{formatRate(telemetry.netUpBps ?? 0)}</span>
              </>
            )}
          </span>
        );
      case 'system':
        return (
          <span className="flex items-center gap-1">
            <Cpu className={`${small} opacity-70`} />
            {telemetry.cpuPercent ?? 0}%
            <span className="opacity-60">· RAM {telemetry.memoryPercent ?? 0}%</span>
          </span>
        );
      case 'clock':
      default:
        return formatClock(now, settings.timeFormat);
    }
  };

  return (
    <span
      data-testid="idle-widget-ticker"
      data-widget={current}
      className={`relative inline-flex h-[18px] min-w-0 items-center overflow-hidden tabular-nums font-semibold tracking-[-0.01em] whitespace-nowrap ${text}`}
    >
      <AnimatePresence mode="popLayout" initial={false}>
        <motion.span
          key={current}
          className="flex items-center"
          initial={settings.reducedMotion ? { opacity: 0 } : { y: 14, opacity: 0 }}
          animate={{ y: 0, opacity: 1 }}
          exit={settings.reducedMotion ? { opacity: 0 } : { y: -14, opacity: 0 }}
          transition={{ type: 'spring', stiffness: 260, damping: 26 }}
        >
          {render(current)}
        </motion.span>
      </AnimatePresence>
    </span>
  );
}
