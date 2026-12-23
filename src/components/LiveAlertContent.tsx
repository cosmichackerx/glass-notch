import {
  BatteryCharging,
  BatteryFull,
  Bluetooth,
  ClipboardCheck,
  Mic,
  Usb,
  Video,
  Sun,
  Volume2,
  VolumeX,
  Wifi,
  WifiOff,
  Zap,
} from 'lucide-react';
import { motion } from 'framer-motion';
import type { EffectiveTheme, LiveAlert, MotionSpeed } from '../types/ipc';
import { getMotionSpring } from '../utils/formatters';

/** Our own in-use colours: violet for the microphone, teal for the camera. */
export const PRIVACY_MIC_COLOR = '#C084FC';
export const PRIVACY_CAMERA_COLOR = '#2DD4BF';

interface LiveAlertContentProps {
  alert: LiveAlert;
  theme: EffectiveTheme;
  accentColor: string;
  reducedMotion: boolean;
  motionSpeed?: MotionSpeed;
}

export function LiveAlertContent({
  alert,
  theme,
  accentColor,
  reducedMotion,
  motionSpeed = 'slow',
}: LiveAlertContentProps) {
  const isDark = theme === 'dark';

  const renderIcon = () => {
    switch (alert.kind) {
      case 'volume':
        return alert.isMuted || alert.valuePercent === 0 ? (
          <VolumeX className="h-4 w-4 text-rose-400" />
        ) : (
          <Volume2 className="h-4 w-4" style={{ color: accentColor }} />
        );
      case 'brightness':
        return <Sun className="h-4 w-4 text-amber-400" />;
      case 'power':
        return alert.isPositive ? (
          <BatteryCharging className="h-4 w-4 text-emerald-400" />
        ) : (
          <Zap className="h-4 w-4 text-amber-400" />
        );
      case 'bluetooth':
        return <Bluetooth className="h-4 w-4 text-sky-400" />;
      case 'wifi':
        return alert.isPositive === false ? (
          <WifiOff className="h-4 w-4 text-amber-400" />
        ) : (
          <Wifi className="h-4 w-4 text-emerald-400" />
        );
      case 'clipboard':
        return <ClipboardCheck className="h-4 w-4 text-sky-400" />;
      case 'charging':
        return <BatteryCharging className="h-4 w-4" style={{ color: accentColor }} />;
      case 'charged':
        return <BatteryFull className="h-4 w-4 text-emerald-400" />;
      case 'usb':
        return <Usb className="h-4 w-4" style={{ color: alert.isPositive ? accentColor : '#94A3B8' }} />;
      case 'privacy':
        return alert.title.startsWith('Camera') ? (
          <Video className="h-4 w-4" style={{ color: PRIVACY_CAMERA_COLOR }} />
        ) : (
          <Mic className="h-4 w-4" style={{ color: PRIVACY_MIC_COLOR }} />
        );
    }
  };

  const hasGauge = typeof alert.valuePercent === 'number';
  const clampedValue = Math.max(0, Math.min(100, alert.valuePercent ?? 0));
  const barColor =
    alert.kind === 'brightness'
      ? '#FBBF24'
      : alert.kind === 'charged'
        ? '#34D399'
        : alert.kind === 'power'
        ? alert.isPositive
          ? '#34D399'
          : '#F59E0B'
        : alert.isMuted
          ? '#FB7185'
          : accentColor;

  const statusBadgeText =
    alert.kind === 'bluetooth' || alert.kind === 'wifi'
      ? alert.isPositive === false
        ? 'Off'
        : 'On'
      : alert.kind === 'power'
        ? alert.isPositive
          ? 'AC Power'
          : 'Battery'
        : alert.kind === 'clipboard'
          ? 'Copied'
          : alert.kind === 'usb'
            ? alert.isPositive
              ? 'Ready'
              : 'Ejected'
            : alert.kind === 'privacy'
              ? 'Live'
              : null;

  return (
    <div className="flex h-full w-full items-center justify-between gap-2.5 px-3.5">
      <div className="flex min-w-0 flex-1 items-center gap-2.5">
        <div
          className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-full ${
            isDark ? 'bg-white/10' : 'bg-slate-900/[0.08]'
          }`}
        >
          {renderIcon()}
        </div>
        <div className="min-w-0 leading-tight">
          <div className="truncate text-[12px] font-semibold tracking-[-0.01em]">
            {alert.title}
          </div>
          {alert.subtitle && (
            <div
              className={`truncate text-[10px] font-medium ${
                isDark ? 'text-slate-300/75' : 'text-slate-600'
              }`}
            >
              {alert.subtitle}
            </div>
          )}
        </div>
      </div>

      {hasGauge ? (
        <div className="flex shrink-0 items-center gap-2">
          <div
            className={`h-1.5 w-[72px] overflow-hidden rounded-full ${
              isDark ? 'bg-white/20' : 'bg-slate-900/18'
            }`}
          >
            <motion.div
              initial={reducedMotion ? false : { width: 0 }}
              animate={{ width: `${clampedValue}%` }}
              transition={reducedMotion ? { duration: 0.1 } : getMotionSpring(motionSpeed, true)}
              className="h-full rounded-full"
              style={{ backgroundColor: barColor }}
            />
          </div>
          <span className="tabular-nums w-8 text-right text-[11px] font-semibold">
            {alert.isMuted ? 'Mute' : `${clampedValue}%`}
          </span>
        </div>
      ) : (
        statusBadgeText && (
          <span
            className={`shrink-0 rounded-full px-2.5 py-0.5 text-[10px] font-semibold ${
              alert.isPositive === false
                ? isDark
                  ? 'bg-amber-400/15 text-amber-300'
                  : 'bg-amber-500/15 text-amber-700'
                : isDark
                  ? 'bg-emerald-400/15 text-emerald-300'
                  : 'bg-emerald-500/15 text-emerald-700'
            }`}
          >
            {statusBadgeText}
          </span>
        )
      )}
    </div>
  );
}
