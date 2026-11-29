import { Battery, BatteryCharging, Disc3, FolderArchive, Timer, Wifi, WifiOff } from 'lucide-react';
import { motion } from 'framer-motion';
import type { EffectiveTheme, MediaState, NotchSettings, SystemTelemetry } from '../types/ipc';
import { formatClock, formatDuration } from '../utils/formatters';
import { AudioEqualizer } from './AudioEqualizer';

interface IdlePillContentProps {
  theme: EffectiveTheme;
  settings: NotchSettings;
  media: MediaState;
  telemetry: SystemTelemetry;
  trayCount: number;
  isHoverPeek: boolean;
  now: Date;
  timerSeconds: number;
  showTimerBadge: boolean;
  onQuickPlayPause: (e: React.MouseEvent) => void;
}

export function IdlePillContent({
  theme,
  settings,
  media,
  telemetry,
  trayCount,
  isHoverPeek,
  now,
  timerSeconds,
  showTimerBadge,
  onQuickPlayPause,
}: IdlePillContentProps) {
  const isDark = theme === 'dark';
  const mutedText = isDark ? 'text-slate-300/80' : 'text-slate-700/80';
  const showMedia = settings.widgets.media && media.hasMedia;
  const clockLabel = formatClock(now, settings.timeFormat);

  const batteryColor =
    telemetry.isCharging
      ? '#34D399'
      : telemetry.batteryPercent <= 20
        ? '#F59E0B'
        : isDark
          ? '#CBD5E1'
          : '#334155';

  if (showMedia) {
    return (
      <div className="flex h-full w-full items-center justify-between gap-2.5 px-2.5">
        {/* Leading album art thumbnail */}
        <div className="flex min-w-0 items-center gap-2">
          <div className="relative h-[22px] w-[22px] shrink-0 overflow-hidden rounded-full ring-1 ring-white/20">
            {media.artworkDataUrl ? (
              <img
                src={media.artworkDataUrl}
                alt={media.title}
                className="h-full w-full object-cover"
              />
            ) : (
              <div
                className="flex h-full w-full items-center justify-center"
                style={{ backgroundColor: `${settings.accentColor}30` }}
              >
                <Disc3 className="h-3.5 w-3.5" style={{ color: settings.accentColor }} />
              </div>
            )}
          </div>
          <div className="min-w-0 leading-tight">
            <div className="truncate text-[12px] font-semibold tracking-[-0.01em]">
              {media.title}
            </div>
            {isHoverPeek && (
              <div className={`truncate text-[10px] font-medium ${mutedText}`}>
                {media.artist || media.sourceApp}
              </div>
            )}
          </div>
        </div>

        {/* Trailing equalizer + optional quick play/pause on hover peek */}
        <div className="flex shrink-0 items-center gap-2">
          {showTimerBadge && (
            <span
              className="tabular-nums rounded-full px-1.5 py-0.5 text-[10px] font-semibold"
              style={{
                backgroundColor: `${settings.accentColor}22`,
                color: settings.accentColor,
              }}
            >
              {formatDuration(timerSeconds)}
            </span>
          )}
          {isHoverPeek && (
            <motion.button
              type="button"
              initial={settings.reducedMotion ? false : { opacity: 0, scale: 0.85 }}
              animate={{ opacity: 1, scale: 1 }}
              onClick={onQuickPlayPause}
              aria-label={media.isPlaying ? 'Pause media' : 'Play media'}
              className={`rounded-full px-2 py-0.5 text-[10px] font-semibold transition-colors ${
                isDark
                  ? 'bg-white/12 text-white hover:bg-white/20'
                  : 'bg-slate-900/10 text-slate-900 hover:bg-slate-900/18'
              }`}
            >
              {media.isPlaying ? 'Pause' : 'Play'}
            </motion.button>
          )}
          <AudioEqualizer
            isPlaying={media.isPlaying}
            accentColor={settings.accentColor}
            reducedMotion={settings.reducedMotion}
            size="sm"
          />
        </div>
      </div>
    );
  }

  return (
    <div className="flex h-full w-full items-center justify-between gap-2 px-3.5">
      {/* Leading telemetry / clock */}
      <div className="flex items-center gap-2">
        <span
          className="h-2 w-2 shrink-0 rounded-full"
          style={{
            backgroundColor: settings.accentColor,
            boxShadow: `0 0 8px ${settings.accentColor}`,
          }}
        />
        {settings.widgets.clockDate ? (
          <span className="tabular-nums text-[12px] font-semibold tracking-[-0.01em]">
            {clockLabel}
          </span>
        ) : (
          <span className="text-[11px] font-semibold tracking-wide opacity-80">Glass Notch</span>
        )}
      </div>

      {/* Center / Hover peek hint */}
      {isHoverPeek && (
        <motion.span
          initial={settings.reducedMotion ? false : { opacity: 0 }}
          animate={{ opacity: 0.72 }}
          className="truncate text-[10px] font-medium"
        >
          Click to expand
        </motion.span>
      )}

      {/* Trailing status badges */}
      <div className="flex items-center gap-2">
        {showTimerBadge && (
          <span
            className="tabular-nums flex items-center gap-1 rounded-full px-1.5 py-0.5 text-[10px] font-semibold"
            style={{
              backgroundColor: `${settings.accentColor}22`,
              color: settings.accentColor,
            }}
          >
            <Timer className="h-2.5 w-2.5" />
            {formatDuration(timerSeconds)}
          </span>
        )}

        {settings.widgets.quickTray && trayCount > 0 && (
          <span
            className={`tabular-nums flex items-center gap-1 rounded-full px-1.5 py-0.5 text-[10px] font-semibold ${
              isDark ? 'bg-white/10 text-slate-200' : 'bg-slate-900/8 text-slate-700'
            }`}
            title={`${trayCount} staged file${trayCount === 1 ? '' : 's'}`}
          >
            <FolderArchive className="h-2.5 w-2.5" />
            {trayCount}
          </span>
        )}

        {settings.widgets.batteryWifi && (
          <div className="flex items-center gap-1.5">
            {telemetry.hasBattery && (
              <span className="tabular-nums flex items-center gap-0.5 text-[11px] font-semibold" style={{ color: batteryColor }}>
                {telemetry.isCharging ? (
                  <BatteryCharging className="h-3.5 w-3.5" />
                ) : (
                  <Battery className="h-3.5 w-3.5" />
                )}
                <span>{telemetry.batteryPercent}%</span>
              </span>
            )}
            {telemetry.wifiConnected ? (
              <Wifi className={`h-3.5 w-3.5 ${mutedText}`} />
            ) : (
              <WifiOff className="h-3.5 w-3.5 text-slate-400/70" />
            )}
          </div>
        )}
      </div>
    </div>
  );
}
