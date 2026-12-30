import { SkipAdButton } from './SkipAdButton';
import { Battery, BatteryCharging, Disc3, Pause, Play, SkipBack, SkipForward, Wifi, WifiOff } from 'lucide-react';
import { motion } from 'framer-motion';
import type { EffectiveTheme, IslandShape, MediaState, NotchSettings, SystemTelemetry } from '../types/ipc';
import { formatClock, getMotionDurationSec, isMinimalIdleShape } from '../utils/formatters';
import { OrbCarousel } from './OrbCarousel';
import { AudioEqualizer } from './AudioEqualizer';
import { IdleWidgetTicker } from './IdleWidgetTicker';
import { PRIVACY_CAMERA_COLOR, PRIVACY_MIC_COLOR } from './LiveAlertContent';

/** Small marks while an app uses the camera (teal) or microphone (violet). */
export function PrivacyMarks({ telemetry, enabled }: { telemetry: SystemTelemetry; enabled: boolean }) {
  if (!enabled || (!telemetry.micInUse && !telemetry.cameraInUse)) return null;
  const mark = (color: string, label: string) => (
    <span
      role="img"
      aria-label={label}
      title={label}
      className="gn-privacy-mark h-[7px] w-[7px] shrink-0 rounded-full"
      style={{ backgroundColor: color, boxShadow: `0 0 7px ${color}` }}
    />
  );
  return (
    <span data-testid="privacy-marks" className="flex shrink-0 items-center gap-1">
      {telemetry.cameraInUse && mark(PRIVACY_CAMERA_COLOR, `Camera in use${telemetry.cameraApp ? ` by ${telemetry.cameraApp}` : ''}`)}
      {telemetry.micInUse && mark(PRIVACY_MIC_COLOR, `Microphone in use${telemetry.micApp ? ` by ${telemetry.micApp}` : ''}`)}
    </span>
  );
}

function batteryColorFor(telemetry: SystemTelemetry, isDark: boolean): string {
  if (telemetry.isCharging) return '#34D399';
  if (telemetry.batteryPercent <= 20) return '#F59E0B';
  return isDark ? '#CBD5E1' : '#334155';
}

interface IdlePillContentProps {
  theme: EffectiveTheme;
  settings: NotchSettings;
  media: MediaState;
  telemetry: SystemTelemetry;
  isHoverPeek: boolean;
  now: Date;
  onQuickPlayPause: (e: React.MouseEvent) => void;
  onQuickPrev?: (e: React.MouseEvent) => void;
  onQuickNext?: (e: React.MouseEvent) => void;
  onSkipAd?: (e: React.MouseEvent) => void;
  shape?: IslandShape;
}

export function IdlePillContent({
  theme,
  settings,
  media,
  telemetry,
  isHoverPeek,
  now,
  onQuickPlayPause,
  onQuickPrev,
  onQuickNext,
  onSkipAd,
  shape = 'capsule',
}: IdlePillContentProps) {
  const isDark = theme === 'dark';
  const mutedText = isDark ? 'text-slate-300/80' : 'text-slate-700/80';
  const showMedia = settings.widgets.media && media.hasMedia;
  const clockLabel = formatClock(now, settings.timeFormat);
  const largeText = settings.textScale === 'large';
  const accent = settings.accentColor;
  const ticker = settings.idleWidgets.enabled;
  const tickerHasBattery = ticker && settings.idleWidgets.items.includes('battery');
  const marks = <PrivacyMarks telemetry={telemetry} enabled={settings.liveInfo.privacyIndicators} />;

  // The orb keeps its scrolling readout while hovered too, so the wheel can flip through it
  if (shape === 'orb') {
    return (
      <OrbCarousel
        settings={settings}
        telemetry={telemetry}
        media={media}
        now={now}
        batteryColor={batteryColorFor(telemetry, isDark)}
      />
    );
  }

  // Small resting shapes: a minimal readout; hovering grows them into the full pill (handled by dimensions)
  if (!isHoverPeek && isMinimalIdleShape(shape)) {
    const playing = showMedia && media.isPlaying;

    return (
      <div data-testid={`idle-${shape}`} className="flex h-full w-full items-center justify-center gap-1.5 px-2.5">
        <span
          className="h-1.5 w-1.5 shrink-0 rounded-full"
          style={{ backgroundColor: playing ? accent : `${accent}99`, boxShadow: `0 0 6px ${accent}` }}
        />
        {ticker ? (
          <IdleWidgetTicker
            settings={settings}
            telemetry={telemetry}
            now={now}
            batteryColor={batteryColorFor(telemetry, isDark)}
            compact
          />
        ) : (
          <span className={`tabular-nums whitespace-nowrap font-semibold tracking-[-0.01em] ${shape === 'tab' ? 'text-[11px]' : 'text-[12px]'}`}>
            {clockLabel}
          </span>
        )}
        {marks}
        {shape === 'micro' && !tickerHasBattery && settings.widgets.batteryWifi && telemetry.hasBattery && (
          <span className="tabular-nums text-[10px] font-semibold" style={{ color: batteryColorFor(telemetry, isDark) }}>
            {telemetry.batteryPercent}%
          </span>
        )}
      </div>
    );
  }

  const batteryColor = batteryColorFor(telemetry, isDark);

  if (showMedia) {
    const showInsideEq = settings.equalizerPlacement === 'inside';
    return (
      <div className="flex h-full w-full items-center justify-between gap-2.5 px-2.5">
        <div className="flex min-w-0 flex-1 items-center gap-2">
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
          <div className="min-w-0 flex-1 leading-tight">
            <div className={`truncate font-semibold tracking-[-0.01em] ${largeText ? 'text-[13px]' : 'text-[12px]'}`}>
              {media.title}
            </div>
            {isHoverPeek && (
              <div className={`truncate text-[10px] font-medium ${mutedText}`}>
                {media.artist || media.sourceApp}
              </div>
            )}
          </div>
        </div>

        <div className="flex shrink-0 items-center gap-2">
          {marks}
          {media.adSkippable && onSkipAd && (
            <SkipAdButton compact accentColor={settings.accentColor} reducedMotion={settings.reducedMotion} onSkip={onSkipAd} />
          )}
          {isHoverPeek && settings.mediaExtras.peekControls && (
            <motion.div
              initial={settings.reducedMotion ? false : { opacity: 0, scale: 0.88 }}
              animate={{ opacity: 1, scale: 1 }}
              transition={{ duration: getMotionDurationSec(settings.motionSpeed) * 0.7 }}
              className="flex items-center gap-0.5"
            >
              {[
                { label: 'Previous track', icon: SkipBack, onClick: onQuickPrev, show: media.canPrev },
                { label: media.isPlaying ? 'Pause media' : 'Play media', icon: media.isPlaying ? Pause : Play, onClick: onQuickPlayPause, show: true },
                { label: 'Next track', icon: SkipForward, onClick: onQuickNext, show: media.canNext },
              ].map(({ label, icon: Icon, onClick, show }) => (
                <button
                  key={label}
                  type="button"
                  aria-label={label}
                  disabled={!show || !onClick}
                  onClick={onClick}
                  className={`flex h-6 w-6 items-center justify-center rounded-full transition-colors disabled:opacity-30 ${
                    isDark ? 'hover:bg-white/15' : 'hover:bg-slate-900/10'
                  }`}
                >
                  <Icon className="h-3.5 w-3.5" fill="currentColor" />
                </button>
              ))}
            </motion.div>
          )}
          {isHoverPeek && !settings.mediaExtras.peekControls && (
            <motion.button
              type="button"
              initial={settings.reducedMotion ? false : { opacity: 0, scale: 0.88 }}
              animate={{ opacity: 1, scale: 1 }}
              transition={{ duration: getMotionDurationSec(settings.motionSpeed) * 0.7 }}
              onClick={onQuickPlayPause}
              aria-label={media.isPlaying ? 'Pause media' : 'Play media'}
              className={`rounded-full px-2 py-0.5 text-[10px] font-semibold whitespace-nowrap transition-colors ${
                isDark
                  ? 'bg-white/12 text-white hover:bg-white/20'
                  : 'bg-slate-900/10 text-slate-900 hover:bg-slate-900/18'
              }`}
            >
              {media.isPlaying ? 'Pause' : 'Play'}
            </motion.button>
          )}

          {showInsideEq ? (
            <AudioEqualizer
              isPlaying={media.isPlaying}
              accentColor={settings.accentColor}
              reducedMotion={settings.reducedMotion}
              motionSpeed={settings.motionSpeed}
              size="sm"
            />
          ) : (
            settings.widgets.clockDate && (
              <span className={`tabular-nums text-[11px] font-semibold ${mutedText}`}>
                {clockLabel}
              </span>
            )
          )}
        </div>
      </div>
    );
  }

  return (
    <div className="flex h-full w-full items-center justify-between gap-2 px-3.5">
      <div className="flex items-center gap-2">
        <span
          className="h-2 w-2 shrink-0 rounded-full"
          style={{
            backgroundColor: settings.accentColor,
            boxShadow: `0 0 8px ${settings.accentColor}`,
          }}
        />
        {ticker ? (
          <IdleWidgetTicker settings={settings} telemetry={telemetry} now={now} batteryColor={batteryColor} />
        ) : settings.widgets.clockDate ? (
          <span className={`tabular-nums font-semibold tracking-[-0.01em] whitespace-nowrap ${largeText ? 'text-[13px]' : 'text-[12px]'}`}>
            {clockLabel}
          </span>
        ) : (
          <span className="whitespace-nowrap text-[11px] font-semibold tracking-wide opacity-80">Glass Notch</span>
        )}
      </div>

      {isHoverPeek && (
        <motion.span
          initial={settings.reducedMotion ? false : { opacity: 0 }}
          animate={{ opacity: 0.72 }}
          transition={{ duration: getMotionDurationSec(settings.motionSpeed) * 0.7 }}
          className="truncate text-[10px] font-medium"
        >
          {settings.expandMode === 'click-only' ? 'Click to open' : 'Expanding...'}
        </motion.span>
      )}

      <div className="flex items-center gap-2">
        {marks}
        {settings.widgets.batteryWifi && (
          <div className="flex items-center gap-1.5">
            {telemetry.hasBattery && !tickerHasBattery && (
              <span className="tabular-nums flex items-center gap-0.5 text-[11px] font-semibold" style={{ color: batteryColor }}>
                {telemetry.isCharging ? (
                  <BatteryCharging className="h-3.5 w-3.5" />
                ) : (
                  <Battery className="h-3.5 w-3.5" />
                )}
                <span>{telemetry.batteryPercent}%</span>
              </span>
            )}
            {!telemetry.wifiAvailable ? null : telemetry.wifiConnected ? (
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
