import { SkipAdButton } from './SkipAdButton';
import {
  Battery,
  BatteryCharging,
  Bluetooth,
  BluetoothOff,
  Camera,
  Copy,
  Disc3,
  Pause,
  Play,
  Plug,
  Settings,
  Settings2,
  SkipBack,
  SkipForward,
  SlidersHorizontal,
  Sun,
  Volume2,
  VolumeX,
  Wifi,
  WifiOff,
  type LucideIcon,
} from 'lucide-react';
import type {
  ClipboardItem,
  ClipStyle,
  EffectiveTheme,
  ExpandedTab,
  MediaState,
  NotchSettings,
  SystemTelemetry,
} from '../types/ipc';
import { formatClock, formatDateBadge, formatDuration } from '../utils/formatters';
import { AudioEqualizer } from './AudioEqualizer';
import { ClipHistory } from './ClipHistory';
import { QuickLaunchGrid } from './QuickLaunchGrid';

interface ExpandedIslandContentProps {
  theme: EffectiveTheme;
  settings: NotchSettings;
  media: MediaState;
  telemetry: SystemTelemetry;
  clipboardItems: ClipboardItem[];
  activeTab: ExpandedTab;
  now: Date;
  targetWidth: number;
  onSelectTab: (tab: ExpandedTab) => void;
  onPlayPause: () => void;
  onNext: () => void;
  onSkipAd?: () => void;
  onPrev: () => void;
  onSeek: (positionSec: number) => void;
  onCopyTrack: () => void;
  onVolumeChange: (percent: number) => void;
  onToggleMute: () => void;
  onBrightnessChange: (percent: number) => void;
  onToggleWifi: () => void;
  onToggleBluetooth: () => void;
  onOpenSettings: () => void;
  onOpenWindowsSettingsPage: (page: 'wifi' | 'bluetooth' | 'display' | 'main') => void;
  onCopyClipboardItem: (item: ClipboardItem) => void;
  onDeleteClipboardItem: (id: string) => void;
  onClearClipboard: () => void;
  onClipStyleChange?: (style: ClipStyle) => void;
  onSnipScreen: () => void;
  onScratchpadChange: (text: string) => void;
  onLaunchApp?: (app: string) => void;
}

export function ExpandedIslandContent({
  theme,
  settings,
  media,
  telemetry,
  clipboardItems,
  activeTab,
  now,
  targetWidth,
  onSelectTab,
  onPlayPause,
  onNext,
  onSkipAd,
  onPrev,
  onSeek,
  onCopyTrack,
  onVolumeChange,
  onToggleMute,
  onBrightnessChange,
  onToggleWifi,
  onToggleBluetooth,
  onOpenSettings,
  onOpenWindowsSettingsPage,
  onCopyClipboardItem,
  onDeleteClipboardItem,
  onClearClipboard,
  onClipStyleChange,
  onSnipScreen,
  onScratchpadChange,
  onLaunchApp,
}: ExpandedIslandContentProps) {
  const isDark = theme === 'dark';
  const largeText = settings.textScale === 'large';

  const surfaceCard = isDark
    ? 'bg-white/[0.06] border border-white/[0.08]'
    : 'bg-slate-900/[0.045] border border-slate-900/[0.08]';
  const subtleBtn = isDark
    ? 'hover:bg-white/12 text-slate-200'
    : 'hover:bg-slate-900/10 text-slate-800';
  const mutedText = isDark ? 'text-slate-300/75' : 'text-slate-600';

  const progressRatio =
    media.durationSec > 0 ? Math.min(100, Math.max(0, (media.positionSec / media.durationSec) * 100)) : 0;

  const allTabs: Array<{ id: ExpandedTab; label: string; enabled: boolean }> = [
    { id: 'overview', label: 'Now Playing', enabled: true },
    {
      id: 'clipboard',
      label: `Clips${clipboardItems.length > 0 ? ` (${clipboardItems.length})` : ''}`,
      enabled: settings.widgets.clipboard,
    },
    { id: 'tools', label: 'Controls', enabled: settings.widgets.tools },
    { id: 'launch', label: 'Apps', enabled: settings.quickLaunch.length > 0 && Boolean(onLaunchApp) },
  ];
  const tabs = allTabs.filter((t) => t.enabled);

  // `active` is left out for plain actions, so they are not announced as toggles
  const quickTiles: Array<{
    id: string;
    label: string;
    title: string;
    icon: LucideIcon;
    active?: boolean;
    onClick: () => void;
  }> = [
    {
      id: 'wifi',
      label: telemetry.wifiConnected && telemetry.wifiSsid ? telemetry.wifiSsid : 'Wi-Fi',
      title: `Wi-Fi: ${telemetry.wifiRadioOn ? telemetry.wifiSsid || 'On' : 'Off'}`,
      icon: telemetry.wifiRadioOn ? Wifi : WifiOff,
      active: telemetry.wifiRadioOn,
      onClick: onToggleWifi,
    },
    {
      id: 'bluetooth',
      label: 'Bluetooth',
      title: `Bluetooth: ${telemetry.bluetoothOn ? 'On' : 'Off'}`,
      icon: telemetry.bluetoothOn ? Bluetooth : BluetoothOff,
      active: telemetry.bluetoothOn,
      onClick: onToggleBluetooth,
    },
    {
      id: 'sound',
      label: 'Sound',
      title: `Sound: ${telemetry.isMuted ? 'Muted' : 'On'}`,
      icon: telemetry.isMuted ? VolumeX : Volume2,
      active: !telemetry.isMuted,
      onClick: onToggleMute,
    },
    { id: 'snip', label: 'Snip', title: 'Snip screen', icon: Camera, onClick: onSnipScreen },
    {
      id: 'windows',
      label: 'Windows',
      title: 'Open Windows Settings',
      icon: Settings2,
      onClick: () => onOpenWindowsSettingsPage('main'),
    },
  ].filter(
    // A PC without the hardware has nothing to switch; a radio that is only turned off stays
    ({ id }) => (id !== 'wifi' || telemetry.wifiAvailable) && (id !== 'bluetooth' || telemetry.bluetoothAvailable)
  );

  return (
    <div
      className="mx-auto flex h-full flex-col justify-between p-3.5"
      style={{ width: targetWidth }}
    >
      {/* Header strip: Tabs + Telemetry + Settings gear */}
      <div className="flex items-center justify-between gap-2">
        <div
          role="tablist"
          aria-label="Glass Notch Views"
          className={`flex shrink-0 items-center gap-0.5 rounded-full p-0.5 ${
            isDark ? 'bg-white/[0.07]' : 'bg-slate-900/[0.06]'
          }`}
        >
          {tabs.map((tab) => {
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => onSelectTab(tab.id)}
                className={`whitespace-nowrap rounded-full px-2.5 py-1 text-[11px] font-semibold transition-colors duration-200 ${
                  active
                    ? isDark
                      ? 'bg-white/16 text-white shadow-sm'
                      : 'bg-white text-slate-900 shadow-sm'
                    : `${mutedText} hover:opacity-100`
                }`}
              >
                {tab.label}
              </button>
            );
          })}
        </div>

        <div className="flex shrink-0 items-center gap-2">
          {settings.widgets.batteryWifi && (
            <div className={`flex items-center gap-1.5 text-[11px] font-semibold ${mutedText}`}>
              {telemetry.hasBattery ? (
                <span className="tabular-nums flex items-center gap-1" title="Battery status">
                  {telemetry.isCharging ? (
                    <BatteryCharging className="h-3.5 w-3.5 text-emerald-400" />
                  ) : (
                    <Battery className="h-3.5 w-3.5" />
                  )}
                  {telemetry.batteryPercent}%
                </span>
              ) : (
                <span className="flex items-center gap-0.5" title="Desktop AC Power">
                  <Plug className="h-3 w-3 text-emerald-400" />
                  AC
                </span>
              )}
              {!telemetry.wifiAvailable ? null : telemetry.wifiConnected ? (
                <Wifi className="h-3.5 w-3.5" />
              ) : (
                <WifiOff className="h-3.5 w-3.5 opacity-60" />
              )}
            </div>
          )}

          {settings.widgets.clockDate && (
            <span className="tabular-nums whitespace-nowrap text-[11px] font-semibold opacity-90">
              {formatClock(now, settings.timeFormat)}
            </span>
          )}

          <button
            type="button"
            onClick={onOpenSettings}
            aria-label="Open Settings"
            title="Glass Notch Settings"
            className={`flex h-6 w-6 items-center justify-center rounded-full transition-colors ${subtleBtn}`}
          >
            <Settings className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>

      {/* Main Content Area */}
      {activeTab === 'overview' && (
        <div className="mt-2.5 flex flex-1 flex-col justify-between gap-2.5">
          {settings.widgets.media && media.hasMedia ? (
            <div className={`flex flex-1 flex-col justify-between rounded-2xl p-3 ${surfaceCard}`}>
              <div className="flex items-center gap-3">
                <div className="relative h-14 w-14 shrink-0 overflow-hidden rounded-xl shadow-md ring-1 ring-white/15">
                  {media.artworkDataUrl ? (
                    <img
                      src={media.artworkDataUrl}
                      alt={`${media.title} cover`}
                      className="h-full w-full object-cover"
                    />
                  ) : (
                    <div
                      className="flex h-full w-full items-center justify-center"
                      style={{ backgroundColor: `${settings.accentColor}28` }}
                    >
                      <Disc3 className="h-6 w-6" style={{ color: settings.accentColor }} />
                    </div>
                  )}
                </div>

                <div className="min-w-0 flex-1">
                  <div className="flex items-center justify-between gap-2">
                    <span
                      className="truncate text-[10px] font-semibold uppercase tracking-wider"
                      style={{ color: settings.accentColor }}
                    >
                      {media.sourceApp || 'Media'}
                    </span>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={onCopyTrack}
                        aria-label="Copy track info"
                        title="Copy track title & artist"
                        className={`flex h-5 w-5 items-center justify-center rounded-full transition-colors ${subtleBtn}`}
                      >
                        <Copy className="h-3 w-3" />
                      </button>
                      <AudioEqualizer
                        isPlaying={media.isPlaying}
                        accentColor={settings.accentColor}
                        reducedMotion={settings.reducedMotion}
                        motionSpeed={settings.motionSpeed}
                        size="md"
                      />
                    </div>
                  </div>
                  <div className={`mt-0.5 truncate font-semibold tracking-[-0.015em] ${largeText ? 'text-[15px]' : 'text-[14px]'}`}>
                    {media.title}
                  </div>
                  <div className={`truncate font-medium ${mutedText} ${largeText ? 'text-[13px]' : 'text-[12px]'}`}>
                    {media.artist || media.album || 'Unknown Artist'}
                  </div>
                  {media.adSkippable && onSkipAd && (
                    <div className="mt-1.5">
                      <SkipAdButton accentColor={settings.accentColor} reducedMotion={settings.reducedMotion} onSkip={onSkipAd} />
                    </div>
                  )}
                </div>
              </div>

              <div className="mt-2 flex flex-col gap-2">
                <div className="flex items-center gap-2">
                  <span className={`tabular-nums w-8 text-[10px] font-medium ${mutedText}`}>
                    {formatDuration(media.positionSec)}
                  </span>
                  <input
                    type="range"
                    aria-label="Media playback position"
                    min={0}
                    max={Math.max(1, Math.floor(media.durationSec))}
                    value={Math.min(Math.floor(media.positionSec), Math.max(1, Math.floor(media.durationSec)))}
                    disabled={!media.canSeek}
                    onChange={(e) => onSeek(Number(e.target.value))}
                    className="glass-slider h-2 flex-1"
                    style={{
                      background: `linear-gradient(90deg, ${settings.accentColor} ${progressRatio}%, ${
                        isDark ? 'rgba(255,255,255,0.16)' : 'rgba(15,23,42,0.16)'
                      } ${progressRatio}%)`,
                      borderRadius: 9999,
                      height: 4,
                    }}
                  />
                  <span className={`tabular-nums w-8 text-right text-[10px] font-medium ${mutedText}`}>
                    {formatDuration(media.durationSec)}
                  </span>
                </div>

                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={onToggleMute}
                      aria-label={telemetry.isMuted ? 'Unmute audio' : 'Mute audio'}
                      className={`flex h-7 w-7 items-center justify-center rounded-full transition-colors ${subtleBtn}`}
                    >
                      {telemetry.isMuted || telemetry.volumePercent === 0 ? (
                        <VolumeX className="h-3.5 w-3.5 text-rose-400" />
                      ) : (
                        <Volume2 className="h-3.5 w-3.5" />
                      )}
                    </button>
                    <span className={`tabular-nums text-[11px] font-medium ${mutedText}`}>
                      {telemetry.isMuted ? 'Muted' : `${telemetry.volumePercent}%`}
                    </span>
                  </div>

                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={onPrev}
                      disabled={!media.canPrev}
                      aria-label="Previous track"
                      className={`flex h-8 w-8 items-center justify-center rounded-full transition-colors disabled:opacity-35 ${subtleBtn}`}
                    >
                      <SkipBack className="h-4 w-4 fill-current" />
                    </button>
                    <button
                      type="button"
                      onClick={onPlayPause}
                      aria-label={media.isPlaying ? 'Pause' : 'Play'}
                      className="flex h-9 w-9 items-center justify-center rounded-full text-slate-950 shadow-sm transition-transform active:scale-95"
                      style={{ backgroundColor: settings.accentColor }}
                    >
                      {media.isPlaying ? (
                        <Pause className="h-4 w-4 fill-current" />
                      ) : (
                        <Play className="ml-0.5 h-4 w-4 fill-current" />
                      )}
                    </button>
                    <button
                      type="button"
                      onClick={onNext}
                      disabled={!media.canNext}
                      aria-label="Next track"
                      className={`flex h-8 w-8 items-center justify-center rounded-full transition-colors disabled:opacity-35 ${subtleBtn}`}
                    >
                      <SkipForward className="h-4 w-4 fill-current" />
                    </button>
                  </div>

                  <div className={`text-right text-[10px] font-medium ${mutedText}`}>
                    {formatDateBadge(now)}
                  </div>
                </div>
              </div>
            </div>
          ) : (
            /* Graceful No-Media Card: a calm clock face (toggles and sliders live in Controls) */
            <div className={`relative flex flex-1 flex-col items-center justify-center rounded-2xl p-3.5 ${surfaceCard}`}>
              <div className="tabular-nums text-[44px] font-semibold leading-none tracking-[-0.03em]">
                {formatClock(now, settings.timeFormat)}
              </div>
              <div className={`mt-2 text-[12px] font-medium ${mutedText}`}>{formatDateBadge(now)}</div>
              <div
                className={`mt-4 flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[11px] font-semibold ${
                  isDark ? 'bg-white/[0.08] text-slate-300' : 'bg-slate-900/6 text-slate-700'
                }`}
              >
                <Disc3 className="h-3.5 w-3.5 opacity-70" />
                No Media Playing
              </div>
              <button
                type="button"
                onClick={onSnipScreen}
                aria-label="Snip screen"
                title="Snip screen"
                className={`absolute bottom-3 right-3 flex h-8 w-8 items-center justify-center rounded-full transition-colors ${surfaceCard} ${subtleBtn}`}
              >
                <Camera className="h-3.5 w-3.5" />
              </button>
            </div>
          )}
        </div>
      )}

      {activeTab === 'clipboard' && (
        <ClipHistory
          items={clipboardItems}
          style={settings.clipStyle}
          now={now}
          accentColor={settings.accentColor}
          isDark={isDark}
          largeText={largeText}
          onStyleChange={(style) => onClipStyleChange?.(style)}
          onCopy={onCopyClipboardItem}
          onDelete={onDeleteClipboardItem}
          onClear={onClearClipboard}
        />
      )}

      {activeTab === 'launch' && onLaunchApp && (
        <QuickLaunchGrid apps={settings.quickLaunch} isDark={isDark} onLaunch={onLaunchApp} />
      )}

      {activeTab === 'tools' && (
        <div className="mt-2.5 flex flex-1 flex-col justify-between gap-2 overflow-hidden">
          {/* One row of small round quick-settings buttons, filled with the accent colour when on */}
          <div className="grid gap-1" style={{ gridTemplateColumns: `repeat(${quickTiles.length}, minmax(0, 1fr))` }}>
            {quickTiles.map(({ id, label, title, icon: Icon, active, onClick }) => (
              <button
                key={id}
                type="button"
                onClick={onClick}
                aria-pressed={active}
                title={title}
                className="group flex min-w-0 flex-col items-center gap-1 rounded-xl"
              >
                <span
                  className={`flex h-9 w-9 items-center justify-center rounded-full transition group-active:scale-90 ${
                    active
                      ? 'text-slate-950 shadow-sm group-hover:brightness-110'
                      : isDark
                        ? 'bg-white/10 text-slate-200 group-hover:bg-white/16'
                        : 'bg-slate-900/[0.08] text-slate-700 group-hover:bg-slate-900/14'
                  }`}
                  style={active ? { backgroundColor: settings.accentColor } : undefined}
                >
                  <Icon className="h-4 w-4" />
                </span>
                <span className={`w-full truncate text-center text-[10px] font-medium leading-tight ${mutedText}`}>
                  {label}
                </span>
              </button>
            ))}
          </div>

          {/* System Volume & Brightness Sliders */}
          <div className={`flex flex-col gap-1.5 rounded-2xl px-3 py-2 ${surfaceCard}`}>
            <div className="flex items-center gap-2.5">
              <button
                type="button"
                onClick={onToggleMute}
                aria-label="Toggle Mute"
                className={`flex h-6 w-6 items-center justify-center rounded-full ${subtleBtn}`}
              >
                {telemetry.isMuted ? <VolumeX className="h-3.5 w-3.5 text-rose-400" /> : <Volume2 className="h-3.5 w-3.5" />}
              </button>
              <input
                type="range"
                aria-label="Volume control"
                min={0}
                max={100}
                value={telemetry.isMuted ? 0 : telemetry.volumePercent}
                onChange={(e) => onVolumeChange(Number(e.target.value))}
                className="glass-slider flex-1"
                style={{
                  background: `linear-gradient(90deg, ${settings.accentColor} ${
                    telemetry.isMuted ? 0 : telemetry.volumePercent
                  }%, ${isDark ? 'rgba(255,255,255,0.16)' : 'rgba(15,23,42,0.16)'} ${
                    telemetry.isMuted ? 0 : telemetry.volumePercent
                  }%)`,
                  borderRadius: 9999,
                  height: 4,
                }}
              />
              <span className={`tabular-nums w-8 text-right text-[11px] font-semibold ${mutedText}`}>
                {telemetry.isMuted ? 'Mute' : `${telemetry.volumePercent}%`}
              </span>
            </div>

            <div className="flex items-center gap-2.5">
              <div className="flex h-6 w-6 items-center justify-center">
                <Sun className={`h-3.5 w-3.5 ${telemetry.supportsBrightness ? 'text-amber-400' : 'opacity-40'}`} />
              </div>
              {telemetry.supportsBrightness ? (
                <>
                  <input
                    type="range"
                    aria-label="Brightness control"
                    min={0}
                    max={100}
                    value={telemetry.brightnessPercent}
                    onChange={(e) => onBrightnessChange(Number(e.target.value))}
                    className="glass-slider flex-1"
                    style={{
                      background: `linear-gradient(90deg, #FBBF24 ${telemetry.brightnessPercent}%, ${
                        isDark ? 'rgba(255,255,255,0.16)' : 'rgba(15,23,42,0.16)'
                      } ${telemetry.brightnessPercent}%)`,
                      borderRadius: 9999,
                      height: 4,
                    }}
                  />
                  <span className={`tabular-nums w-8 text-right text-[11px] font-semibold ${mutedText}`}>
                    {telemetry.brightnessPercent}%
                  </span>
                </>
              ) : (
                <div className={`flex flex-1 items-center gap-1.5 text-[11px] ${mutedText}`}>
                  <SlidersHorizontal className="h-3 w-3 opacity-70" />
                  External display brightness unavailable
                </div>
              )}
            </div>
          </div>

          {/* Quick Scratchpad */}
          <div className={`flex flex-1 rounded-2xl px-3 py-2 ${surfaceCard}`}>
            <textarea
              aria-label="Quick scratchpad"
              value={settings.scratchpad}
              onChange={(e) => onScratchpadChange(e.target.value)}
              placeholder="Quick scratchpad..."
              className={`glass-scroll h-full flex-1 resize-none bg-transparent text-[11px] leading-snug placeholder:opacity-50 focus:outline-none ${
                isDark ? 'text-slate-100' : 'text-slate-900'
              }`}
            />
          </div>
        </div>
      )}
    </div>
  );
}
