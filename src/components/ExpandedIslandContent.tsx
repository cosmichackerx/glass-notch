import {
  Battery,
  BatteryCharging,
  Bluetooth,
  BluetoothOff,
  Camera,
  Clipboard,
  Copy,
  Disc3,
  Moon,
  MousePointerClick,
  Pause,
  Play,
  Plug,
  Settings,
  SkipBack,
  SkipForward,
  SlidersHorizontal,
  Sun,
  Trash2,
  Volume2,
  VolumeX,
  Wifi,
  WifiOff,
  X,
} from 'lucide-react';
import type {
  ClipboardItem,
  EffectiveTheme,
  ExpandedTab,
  MediaState,
  NotchSettings,
  SystemTelemetry,
} from '../types/ipc';
import { formatClock, formatDateBadge, formatDuration } from '../utils/formatters';
import { AudioEqualizer } from './AudioEqualizer';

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
  onPrev: () => void;
  onSeek: (positionSec: number) => void;
  onCopyTrack: () => void;
  onVolumeChange: (percent: number) => void;
  onToggleMute: () => void;
  onBrightnessChange: (percent: number) => void;
  onToggleWifi: () => void;
  onToggleBluetooth: () => void;
  onToggleWindowsTheme: () => void;
  onOpenSettings: () => void;
  onOpenWindowsSettingsPage: (page: 'wifi' | 'bluetooth' | 'display' | 'main') => void;
  onCopyClipboardItem: (item: ClipboardItem) => void;
  onDeleteClipboardItem: (id: string) => void;
  onClearClipboard: () => void;
  onSnipScreen: () => void;
  onScratchpadChange: (text: string) => void;
  onToggleFocusGuard: () => void;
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
  onPrev,
  onSeek,
  onCopyTrack,
  onVolumeChange,
  onToggleMute,
  onBrightnessChange,
  onToggleWifi,
  onToggleBluetooth,
  onToggleWindowsTheme,
  onOpenSettings,
  onOpenWindowsSettingsPage,
  onCopyClipboardItem,
  onDeleteClipboardItem,
  onClearClipboard,
  onSnipScreen,
  onScratchpadChange,
  onToggleFocusGuard,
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
  ];
  const tabs = allTabs.filter((t) => t.enabled);

  const toggleButtonStyle = (active: boolean) =>
    active
      ? {
          backgroundColor: `${settings.accentColor}26`,
          borderColor: `${settings.accentColor}75`,
          color: isDark ? '#F8FAFC' : '#0F172A',
        }
      : undefined;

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
              {telemetry.wifiConnected ? (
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
            /* Graceful No-Media Card with Quick Wi-Fi, Bluetooth, Mute Pills */
            <div className={`flex flex-1 flex-col justify-between rounded-2xl p-3.5 ${surfaceCard}`}>
              <div className="flex items-start justify-between">
                <div>
                  <div className="tabular-nums text-[26px] font-semibold leading-none tracking-[-0.03em]">
                    {formatClock(now, settings.timeFormat)}
                  </div>
                  <div className={`mt-1.5 text-[12px] font-medium ${mutedText}`}>
                    {formatDateBadge(now)}
                    {telemetry.wifiConnected && telemetry.wifiSsid ? ` · ${telemetry.wifiSsid}` : ''}
                  </div>
                </div>
                <div
                  className={`flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[11px] font-semibold ${
                    isDark ? 'bg-white/8 text-slate-300' : 'bg-slate-900/6 text-slate-700'
                  }`}
                >
                  <Disc3 className="h-3.5 w-3.5 opacity-70" />
                  No Media Playing
                </div>
              </div>

              {/* Quick inline toggles + volume bar */}
              <div className="flex flex-col gap-2.5 pt-1">
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={onToggleWifi}
                    aria-pressed={telemetry.wifiRadioOn}
                    className={`flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11px] font-semibold transition-colors ${surfaceCard} ${subtleBtn}`}
                    style={toggleButtonStyle(telemetry.wifiRadioOn)}
                  >
                    {telemetry.wifiRadioOn ? <Wifi className="h-3 w-3" /> : <WifiOff className="h-3 w-3" />}
                    Wi-Fi {telemetry.wifiRadioOn ? 'On' : 'Off'}
                  </button>
                  <button
                    type="button"
                    onClick={onToggleBluetooth}
                    aria-pressed={telemetry.bluetoothOn}
                    className={`flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11px] font-semibold transition-colors ${surfaceCard} ${subtleBtn}`}
                    style={toggleButtonStyle(telemetry.bluetoothOn)}
                  >
                    {telemetry.bluetoothOn ? <Bluetooth className="h-3 w-3" /> : <BluetoothOff className="h-3 w-3" />}
                    Bluetooth {telemetry.bluetoothOn ? 'On' : 'Off'}
                  </button>
                  <button
                    type="button"
                    onClick={onSnipScreen}
                    className={`ml-auto flex items-center gap-1 rounded-full border px-2.5 py-1 text-[11px] font-semibold transition-colors ${surfaceCard} ${subtleBtn}`}
                  >
                    <Camera className="h-3 w-3" />
                    Snip
                  </button>
                </div>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={onToggleMute}
                    aria-label={telemetry.isMuted ? 'Unmute' : 'Mute'}
                    className={`flex h-7 w-7 items-center justify-center rounded-full ${subtleBtn}`}
                  >
                    {telemetry.isMuted ? <VolumeX className="h-3.5 w-3.5 text-rose-400" /> : <Volume2 className="h-3.5 w-3.5" />}
                  </button>
                  <input
                    type="range"
                    aria-label="System volume"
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
              </div>
            </div>
          )}
        </div>
      )}

      {activeTab === 'clipboard' && (
        <div className="mt-2.5 flex flex-1 flex-col justify-between gap-2 overflow-hidden">
          <div className={`flex flex-1 flex-col rounded-2xl p-2.5 ${surfaceCard}`}>
            {clipboardItems.length === 0 ? (
              <div className="flex flex-1 flex-col items-center justify-center gap-1.5 text-center">
                <Clipboard className="h-6 w-6 opacity-75" style={{ color: settings.accentColor }} />
                <div className="text-[12px] font-semibold">Clipboard History Empty</div>
                <div className={`text-[11px] ${mutedText}`}>
                  Copy text anywhere in Windows and it appears here for 1-click reuse
                </div>
              </div>
            ) : (
              <>
                <div className="glass-scroll flex flex-1 flex-col gap-1.5 overflow-y-auto pr-1">
                  {clipboardItems.map((item) => (
                    <div
                      key={item.id}
                      className={`group flex items-center justify-between gap-2 rounded-xl px-2.5 py-1.5 ${
                        isDark ? 'bg-white/[0.05] hover:bg-white/[0.09]' : 'bg-white/60 hover:bg-white/90'
                      }`}
                    >
                      <button
                        type="button"
                        onClick={() => onCopyClipboardItem(item)}
                        className="flex min-w-0 flex-1 items-center gap-2 text-left"
                        title="Click to copy back to clipboard"
                      >
                        <Copy className="h-3.5 w-3.5 shrink-0 opacity-65" style={{ color: settings.accentColor }} />
                        <span className={`truncate font-medium ${largeText ? 'text-[13px]' : 'text-[12px]'}`}>
                          {item.preview}
                        </span>
                      </button>
                      <button
                        type="button"
                        onClick={() => onDeleteClipboardItem(item.id)}
                        aria-label={`Delete snippet ${item.preview}`}
                        className={`rounded-full p-1 hover:text-rose-400 ${subtleBtn}`}
                      >
                        <X className="h-3 w-3" />
                      </button>
                    </div>
                  ))}
                </div>
                <div className="mt-1.5 flex items-center justify-between pt-1">
                  <span className={`text-[10px] font-medium ${mutedText}`}>
                    Click any snippet to copy
                  </span>
                  <button
                    type="button"
                    onClick={onClearClipboard}
                    className={`flex items-center gap-1 rounded-full px-2.5 py-1 text-[11px] font-semibold hover:text-rose-400 ${subtleBtn}`}
                  >
                    <Trash2 className="h-3 w-3" />
                    Clear History
                  </button>
                </div>
              </>
            )}
          </div>
        </div>
      )}

      {activeTab === 'tools' && (
        <div className="mt-2.5 flex flex-1 flex-col justify-between gap-2 overflow-hidden">
          {/* 2x3 Windows Quick Settings Toggle Grid */}
          <div className="grid grid-cols-3 gap-1.5">
            <button
              type="button"
              onClick={onToggleWifi}
              aria-pressed={telemetry.wifiRadioOn}
              className={`flex items-center justify-between gap-1 rounded-xl border px-2.5 py-2 text-[11px] font-semibold transition-colors ${surfaceCard} ${subtleBtn}`}
              style={toggleButtonStyle(telemetry.wifiRadioOn)}
            >
              <span className="flex min-w-0 items-center gap-1.5 truncate">
                {telemetry.wifiRadioOn ? <Wifi className="h-3.5 w-3.5 shrink-0" /> : <WifiOff className="h-3.5 w-3.5 shrink-0" />}
                <span className="truncate">{telemetry.wifiConnected && telemetry.wifiSsid ? telemetry.wifiSsid : 'Wi-Fi'}</span>
              </span>
              <span className="text-[9px] uppercase opacity-75">{telemetry.wifiRadioOn ? 'On' : 'Off'}</span>
            </button>

            <button
              type="button"
              onClick={onToggleBluetooth}
              aria-pressed={telemetry.bluetoothOn}
              className={`flex items-center justify-between gap-1 rounded-xl border px-2.5 py-2 text-[11px] font-semibold transition-colors ${surfaceCard} ${subtleBtn}`}
              style={toggleButtonStyle(telemetry.bluetoothOn)}
            >
              <span className="flex items-center gap-1.5 truncate">
                {telemetry.bluetoothOn ? <Bluetooth className="h-3.5 w-3.5 shrink-0" /> : <BluetoothOff className="h-3.5 w-3.5 shrink-0" />}
                <span>Bluetooth</span>
              </span>
              <span className="text-[9px] uppercase opacity-75">{telemetry.bluetoothOn ? 'On' : 'Off'}</span>
            </button>

            <button
              type="button"
              onClick={onToggleMute}
              aria-pressed={!telemetry.isMuted}
              className={`flex items-center justify-between gap-1 rounded-xl border px-2.5 py-2 text-[11px] font-semibold transition-colors ${surfaceCard} ${subtleBtn}`}
              style={toggleButtonStyle(!telemetry.isMuted)}
            >
              <span className="flex items-center gap-1.5 truncate">
                {telemetry.isMuted ? <VolumeX className="h-3.5 w-3.5 shrink-0 text-rose-400" /> : <Volume2 className="h-3.5 w-3.5 shrink-0" />}
                <span>Sound</span>
              </span>
              <span className="text-[9px] uppercase opacity-75">{telemetry.isMuted ? 'Mute' : 'On'}</span>
            </button>

            <button
              type="button"
              onClick={onToggleWindowsTheme}
              aria-pressed={telemetry.windowsTheme === 'dark'}
              className={`flex items-center justify-between gap-1 rounded-xl border px-2.5 py-2 text-[11px] font-semibold transition-colors ${surfaceCard} ${subtleBtn}`}
              style={toggleButtonStyle(telemetry.windowsTheme === 'dark')}
            >
              <span className="flex items-center gap-1.5 truncate">
                {telemetry.windowsTheme === 'dark' ? <Moon className="h-3.5 w-3.5 shrink-0" /> : <Sun className="h-3.5 w-3.5 shrink-0" />}
                <span>OS Mode</span>
              </span>
              <span className="text-[9px] uppercase opacity-75">{telemetry.windowsTheme === 'dark' ? 'Dark' : 'Light'}</span>
            </button>

            <button
              type="button"
              onClick={onToggleFocusGuard}
              aria-pressed={settings.expandMode === 'click-only'}
              className={`flex items-center justify-between gap-1 rounded-xl border px-2.5 py-2 text-[11px] font-semibold transition-colors ${surfaceCard} ${subtleBtn}`}
              style={toggleButtonStyle(settings.expandMode === 'click-only')}
              title="Toggle Hover & Click vs Click-Only expansion"
            >
              <span className="flex items-center gap-1.5 truncate">
                <MousePointerClick className="h-3.5 w-3.5 shrink-0" />
                <span>{settings.expandMode === 'click-only' ? 'Click Only' : 'Hover'}</span>
              </span>
            </button>

            <button
              type="button"
              onClick={onSnipScreen}
              className={`flex items-center justify-between gap-1 rounded-xl border px-2.5 py-2 text-[11px] font-semibold transition-colors ${surfaceCard} ${subtleBtn}`}
            >
              <span className="flex items-center gap-1.5 truncate">
                <Camera className="h-3.5 w-3.5 shrink-0" style={{ color: settings.accentColor }} />
                <span>Snip</span>
              </span>
              <span className="text-[9px] opacity-65">Win</span>
            </button>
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

          {/* Quick Scratchpad + Windows Settings shortcut */}
          <div className={`flex flex-1 items-center gap-2 rounded-2xl px-3 py-1.5 ${surfaceCard}`}>
            <textarea
              aria-label="Quick scratchpad"
              value={settings.scratchpad}
              onChange={(e) => onScratchpadChange(e.target.value)}
              placeholder="Quick scratchpad..."
              className={`glass-scroll h-full flex-1 resize-none bg-transparent text-[11px] leading-snug placeholder:opacity-50 focus:outline-none ${
                isDark ? 'text-slate-100' : 'text-slate-900'
              }`}
            />
            <button
              type="button"
              onClick={() => onOpenWindowsSettingsPage('main')}
              className={`shrink-0 rounded-lg px-2 py-1 text-[10px] font-semibold ${
                isDark ? 'bg-white/10 hover:bg-white/16' : 'bg-slate-900/8 hover:bg-slate-900/14'
              }`}
              title="Open Windows Settings"
            >
              Win Settings
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
