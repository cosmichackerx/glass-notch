import { HeartPulse, Zap } from 'lucide-react';
import { motion } from 'framer-motion';
import type { LiveAlert, NotchSettings, SystemTelemetry } from '../types/ipc';
import { formatClock } from '../utils/formatters';
import { ChargingScene, shade } from './ChargingScene';

/** At or above this rate the card calls it rapid charging. */
export const RAPID_CHARGE_W = 30;

interface ChargingCardProps {
  alert: LiveAlert;
  settings: NotchSettings;
  telemetry: SystemTelemetry;
  now: Date;
}

export function formatDuration(minutes: number): string {
  if (minutes < 60) return `${minutes} min`;
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  return m === 0 ? `${h} h` : `${h} h ${m} min`;
}

/** The line under "Charging": when it'll be full, or why there's no estimate. */
export function describeChargeEta(
  telemetry: SystemTelemetry,
  percent: number,
  now: Date,
  timeFormat: NotchSettings['timeFormat']
): string {
  if (percent >= 100) return 'Topped up · running on wall power';
  const minutes = telemetry.minutesToFull ?? -1;
  if (minutes > 0) {
    const eta = new Date(now.getTime() + minutes * 60_000);
    return `Full by ${formatClock(eta, timeFormat)} · ${formatDuration(minutes)}`;
  }
  if (telemetry.isCharging && (telemetry.chargeRateW ?? 0) <= 0) return 'Plugged in · charge paused';
  return 'Estimating time to full…';
}

/** Shown in the island while plugging in (and from Settings' preview button). */
export function ChargingCard({ alert, settings, telemetry, now }: ChargingCardProps) {
  const { charging, accentColor: accent, reducedMotion } = settings;
  const isLive = telemetry.hasBattery;
  const percent = isLive ? telemetry.batteryPercent : (alert.valuePercent ?? 64);
  const rate = telemetry.chargeRateW ?? 0;
  const health = telemetry.batteryHealthPercent ?? -1;
  const showDetails = charging.details && (rate > 0 || health > 0);
  const subtitle = !isLive
    ? 'Preview · no battery detected'
    : charging.timeToFull
      ? describeChargeEta(telemetry, percent, now, settings.timeFormat)
      : 'Plugged in';

  return (
    <div data-testid="charging-card" className="flex h-full w-full flex-col justify-between px-4 pb-3 pt-3">
      <div className="flex items-start justify-between gap-3">
        <div className="flex min-w-0 items-center gap-2.5">
          <motion.div
            className="flex h-8 w-8 shrink-0 items-center justify-center rounded-[10px]"
            style={{ background: shade(accent, -0.5, 0.55), boxShadow: `inset 0 0 0 1px ${shade(accent, 0, 0.45)}` }}
            animate={reducedMotion ? undefined : { boxShadow: [`inset 0 0 0 1px ${shade(accent, 0, 0.45)}, 0 0 0px ${accent}`, `inset 0 0 0 1px ${shade(accent, 0, 0.45)}, 0 0 12px ${shade(accent, 0, 0.6)}`, `inset 0 0 0 1px ${shade(accent, 0, 0.45)}, 0 0 0px ${accent}`] }}
            transition={{ duration: 2.2, repeat: Infinity, ease: 'easeInOut' }}
          >
            <Zap className="h-4 w-4" style={{ color: shade(accent, 0.35) }} fill={shade(accent, 0.1, 0.6)} />
          </motion.div>
          <div className="min-w-0 leading-tight">
            <div className="text-[13px] font-semibold tracking-[-0.01em]">{percent >= 100 ? 'Fully charged' : 'Charging'}</div>
            <div className="truncate text-[10.5px] font-medium text-slate-300/75">{subtitle}</div>
          </div>
        </div>
        <div className="flex shrink-0 items-baseline tabular-nums leading-none">
          <span className="text-[30px] font-light tracking-[-0.04em]">{percent}</span>
          <span className="ml-0.5 text-[13px] font-medium text-slate-300/70">%</span>
        </div>
      </div>

      <ChargingScene scene={charging.scene} percent={percent} accent={accent} animate={!reducedMotion} height={24} />

      {showDetails && (
        <div className="flex items-center justify-between text-[10.5px] font-medium text-slate-300/80">
          <span className="flex items-center gap-1.5 tabular-nums">
            <Zap className="h-3 w-3" style={{ color: accent }} />
            {rate > 0 ? `${rate.toFixed(1)} W` : 'Rate unavailable'}
            {rate >= RAPID_CHARGE_W && (
              <span
                className="rounded-full px-1.5 py-px text-[9px] font-semibold uppercase tracking-wider"
                style={{ background: shade(accent, -0.4, 0.5), color: shade(accent, 0.55) }}
              >
                Rapid
              </span>
            )}
          </span>
          {health > 0 && (
            <span className="flex items-center gap-1 tabular-nums">
              <HeartPulse className="h-3 w-3 text-emerald-300/90" />
              Health {health}%
            </span>
          )}
        </div>
      )}
    </div>
  );
}
