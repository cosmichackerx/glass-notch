import { useRef } from 'react';
import {
  Battery,
  BatteryCharging,
  Disc3,
  ExternalLink,
  File as FileIcon,
  FolderArchive,
  GripVertical,
  Pause,
  Play,
  Plug,
  RotateCcw,
  Settings,
  SkipBack,
  SkipForward,
  SlidersHorizontal,
  Sun,
  Timer,
  Trash2,
  UploadCloud,
  Volume2,
  VolumeX,
  Wifi,
  WifiOff,
  X,
} from 'lucide-react';
import type {
  EffectiveTheme,
  ExpandedTab,
  MediaState,
  NotchSettings,
  SystemTelemetry,
  TrayFileItem,
} from '../types/ipc';
import type { TimerState } from '../state/useTimer';
import { formatClock, formatDateBadge, formatDuration, formatFileSize } from '../utils/formatters';
import { AudioEqualizer } from './AudioEqualizer';

interface ExpandedIslandContentProps {
  theme: EffectiveTheme;
  settings: NotchSettings;
  media: MediaState;
  telemetry: SystemTelemetry;
  trayItems: TrayFileItem[];
  activeTab: ExpandedTab;
  now: Date;
  isDragTarget: boolean;
  timerState: TimerState;
  onSelectTab: (tab: ExpandedTab) => void;
  onPlayPause: () => void;
  onNext: () => void;
  onPrev: () => void;
  onSeek: (positionSec: number) => void;
  onVolumeChange: (percent: number) => void;
  onToggleMute: () => void;
  onBrightnessChange: (percent: number) => void;
  onOpenSettings: () => void;
  onRemoveTrayItem: (id: string) => void;
  onClearTray: () => void;
  onOpenTrayItem: (path: string) => void;
  onStartTrayDrag: (paths: string[]) => void;
  onPreviewDropFiles: (files: FileList) => void;
  onTimerModeChange: (mode: 'countdown' | 'stopwatch') => void;
  onTimerPreset: (minutes: number) => void;
  onTimerToggle: () => void;
  onTimerReset: () => void;
}

export function ExpandedIslandContent({
  theme,
  settings,
  media,
  telemetry,
  trayItems,
  activeTab,
  now,
  isDragTarget,
  timerState,
  onSelectTab,
  onPlayPause,
  onNext,
  onPrev,
  onSeek,
  onVolumeChange,
  onToggleMute,
  onBrightnessChange,
  onOpenSettings,
  onRemoveTrayItem,
  onClearTray,
  onOpenTrayItem,
  onStartTrayDrag,
  onPreviewDropFiles,
  onTimerModeChange,
  onTimerPreset,
  onTimerToggle,
  onTimerReset,
}: ExpandedIslandContentProps) {
  const isDark = theme === 'dark';
  const dragStartRef = useRef<{ x: number; y: number; paths: string[] } | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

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
    { id: 'tray', label: `Tray${trayItems.length > 0 ? ` (${trayItems.length})` : ''}`, enabled: settings.widgets.quickTray },
    { id: 'utilities', label: 'Controls', enabled: settings.widgets.utilities },
  ];
  const tabs = allTabs.filter((t) => t.enabled);

  const handleTrayPointerDown = (e: React.PointerEvent, paths: string[]) => {
    if (e.button !== 0 || paths.length === 0) return;
    dragStartRef.current = { x: e.clientX, y: e.clientY, paths };
  };

  const handleTrayPointerMove = (e: React.PointerEvent) => {
    const start = dragStartRef.current;
    if (!start) return;
    const dx = e.clientX - start.x;
    const dy = e.clientY - start.y;
    if (Math.hypot(dx, dy) > 6) {
      dragStartRef.current = null;
      onStartTrayDrag(start.paths);
    }
  };

  const handleTrayPointerUp = () => {
    dragStartRef.current = null;
  };

  return (
    <div
      className="flex h-full w-full flex-col justify-between p-3.5"
      onPointerMove={handleTrayPointerMove}
      onPointerUp={handleTrayPointerUp}
    >
      {/* Header strip: Tabs + Telemetry + Settings gear */}
      <div className="flex items-center justify-between gap-2">
        <div
          role="tablist"
          aria-label="Glass Notch Views"
          className={`flex items-center gap-0.5 rounded-full p-0.5 ${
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
                className={`rounded-full px-2.5 py-1 text-[11px] font-semibold transition-all ${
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

        <div className="flex items-center gap-2">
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
                <span className="flex items-center gap-1" title={`Wi-Fi: ${telemetry.wifiSsid} (${telemetry.wifiSignal}%)`}>
                  <Wifi className="h-3.5 w-3.5" />
                </span>
              ) : (
                <WifiOff className="h-3.5 w-3.5 opacity-60" />
              )}
            </div>
          )}

          {settings.widgets.clockDate && (
            <span className="tabular-nums text-[11px] font-semibold opacity-90">
              {formatClock(now, settings.timeFormat)}
            </span>
          )}

          <button
            type="button"
            onClick={onOpenSettings}
            aria-label="Open Settings"
            title="Settings"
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
                {/* Album artwork */}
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

                {/* Track metadata */}
                <div className="min-w-0 flex-1">
                  <div className="flex items-center justify-between gap-2">
                    <span
                      className="truncate text-[10px] font-semibold uppercase tracking-wider"
                      style={{ color: settings.accentColor }}
                    >
                      {media.sourceApp || 'Media'}
                    </span>
                    <AudioEqualizer
                      isPlaying={media.isPlaying}
                      accentColor={settings.accentColor}
                      reducedMotion={settings.reducedMotion}
                      size="md"
                    />
                  </div>
                  <div className="mt-0.5 truncate text-[14px] font-semibold tracking-[-0.015em]">
                    {media.title}
                  </div>
                  <div className={`truncate text-[12px] font-medium ${mutedText}`}>
                    {media.artist || media.album || 'Unknown Artist'}
                  </div>
                </div>
              </div>

              {/* Scrubber + Controls */}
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
                  {/* Quick Volume pill */}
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

                  {/* Playback transport */}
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
            /* Graceful No-Media Fallback Card */
            <div className={`flex flex-1 flex-col justify-between rounded-2xl p-3.5 ${surfaceCard}`}>
              <div className="flex items-start justify-between">
                <div>
                  <div className="tabular-nums text-[24px] font-semibold leading-none tracking-[-0.03em]">
                    {formatClock(now, settings.timeFormat)}
                  </div>
                  <div className={`mt-1 text-[12px] font-medium ${mutedText}`}>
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

              <div className="flex items-center justify-between gap-3 pt-2">
                <div className="flex flex-1 items-center gap-2">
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

      {activeTab === 'tray' && (
        <div className="mt-2.5 flex flex-1 flex-col justify-between gap-2 overflow-hidden">
          <div
            className={`flex flex-1 flex-col rounded-2xl p-2.5 transition-colors ${surfaceCard} ${
              isDragTarget ? 'ring-2 ring-sky-400/70' : ''
            }`}
          >
            {trayItems.length === 0 ? (
              <div className="flex flex-1 flex-col items-center justify-center gap-1.5 text-center">
                <UploadCloud className="h-6 w-6 opacity-75" style={{ color: settings.accentColor }} />
                <div className="text-[12px] font-semibold">Drop files onto the notch</div>
                <div className={`text-[11px] ${mutedText}`}>
                  Hold temporary files here and drag them out anywhere
                </div>
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className={`mt-1 rounded-full px-3 py-1 text-[11px] font-semibold transition-colors ${
                    isDark ? 'bg-white/10 hover:bg-white/16' : 'bg-slate-900/8 hover:bg-slate-900/14'
                  }`}
                >
                  Add File
                </button>
              </div>
            ) : (
              <>
                <div className="glass-scroll flex flex-1 flex-col gap-1.5 overflow-y-auto pr-1">
                  {trayItems.map((item) => (
                    <div
                      key={item.id}
                      onPointerDown={(e) => handleTrayPointerDown(e, [item.path])}
                      className={`group flex cursor-grab items-center justify-between gap-2 rounded-xl px-2.5 py-1.5 active:cursor-grabbing ${
                        isDark ? 'bg-white/[0.05] hover:bg-white/[0.09]' : 'bg-white/60 hover:bg-white/90'
                      }`}
                      title="Drag out to another app or Explorer"
                    >
                      <div className="flex min-w-0 items-center gap-2">
                        <GripVertical className="h-3.5 w-3.5 shrink-0 opacity-40 group-hover:opacity-80" />
                        {item.iconDataUrl ? (
                          <img src={item.iconDataUrl} alt="" className="h-5 w-5 shrink-0 rounded" />
                        ) : (
                          <FileIcon className="h-4 w-4 shrink-0" style={{ color: settings.accentColor }} />
                        )}
                        <div className="min-w-0">
                          <div className="truncate text-[12px] font-semibold">{item.name}</div>
                          <div className={`tabular-nums text-[10px] ${mutedText}`}>
                            {formatFileSize(item.sizeBytes)}
                          </div>
                        </div>
                      </div>

                      <div className="flex shrink-0 items-center gap-1">
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            onOpenTrayItem(item.path);
                          }}
                          aria-label={`Reveal ${item.name}`}
                          className={`rounded-full p-1 ${subtleBtn}`}
                        >
                          <ExternalLink className="h-3 w-3" />
                        </button>
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            onRemoveTrayItem(item.id);
                          }}
                          aria-label={`Remove ${item.name}`}
                          className={`rounded-full p-1 hover:text-rose-400 ${subtleBtn}`}
                        >
                          <X className="h-3 w-3" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>

                <div className="mt-2 flex items-center justify-between pt-1">
                  <button
                    type="button"
                    onPointerDown={(e) =>
                      handleTrayPointerDown(
                        e,
                        trayItems.map((i) => i.path)
                      )
                    }
                    onClick={() => onStartTrayDrag(trayItems.map((i) => i.path))}
                    className="flex items-center gap-1.5 rounded-full px-3 py-1 text-[11px] font-semibold text-slate-950"
                    style={{ backgroundColor: settings.accentColor }}
                  >
                    <FolderArchive className="h-3 w-3" />
                    Drag All ({trayItems.length})
                  </button>
                  <button
                    type="button"
                    onClick={onClearTray}
                    className={`flex items-center gap-1 rounded-full px-2.5 py-1 text-[11px] font-semibold hover:text-rose-400 ${subtleBtn}`}
                  >
                    <Trash2 className="h-3 w-3" />
                    Clear
                  </button>
                </div>
              </>
            )}
            <input
              ref={fileInputRef}
              type="file"
              multiple
              className="hidden"
              onChange={(e) => {
                if (e.target.files && e.target.files.length > 0) {
                  onPreviewDropFiles(e.target.files);
                }
              }}
            />
          </div>
        </div>
      )}

      {activeTab === 'utilities' && (
        <div className="mt-2.5 flex flex-1 flex-col justify-between gap-2">
          {/* Focus Timer & Stopwatch */}
          <div className={`flex items-center justify-between rounded-2xl px-3 py-2.5 ${surfaceCard}`}>
            <div className="flex items-center gap-2.5">
              <div
                className={`flex h-9 w-9 items-center justify-center rounded-xl ${
                  isDark ? 'bg-white/10' : 'bg-slate-900/8'
                }`}
              >
                <Timer className="h-4 w-4" style={{ color: settings.accentColor }} />
              </div>
              <div>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => onTimerModeChange('countdown')}
                    className={`text-[10px] font-semibold uppercase tracking-wide ${
                      timerState.mode === 'countdown' ? '' : mutedText
                    }`}
                  >
                    Timer
                  </button>
                  <span className={`text-[10px] ${mutedText}`}>/</span>
                  <button
                    type="button"
                    onClick={() => onTimerModeChange('stopwatch')}
                    className={`text-[10px] font-semibold uppercase tracking-wide ${
                      timerState.mode === 'stopwatch' ? '' : mutedText
                    }`}
                  >
                    Stopwatch
                  </button>
                </div>
                <div className="tabular-nums text-[20px] font-semibold leading-tight tracking-[-0.02em]">
                  {formatDuration(
                    timerState.mode === 'countdown' ? timerState.remainingSec : timerState.elapsedSec
                  )}
                </div>
              </div>
            </div>

            <div className="flex items-center gap-1.5">
              {timerState.mode === 'countdown' &&
                [5, 15, 25].map((m) => (
                  <button
                    key={m}
                    type="button"
                    onClick={() => onTimerPreset(m)}
                    className={`rounded-full px-2 py-1 text-[10px] font-semibold ${subtleBtn}`}
                  >
                    {m}m
                  </button>
                ))}
              <button
                type="button"
                onClick={onTimerToggle}
                aria-label={timerState.running ? 'Pause timer' : 'Start timer'}
                className="flex h-7 w-7 items-center justify-center rounded-full text-slate-950"
                style={{ backgroundColor: settings.accentColor }}
              >
                {timerState.running ? <Pause className="h-3.5 w-3.5 fill-current" /> : <Play className="ml-0.5 h-3.5 w-3.5 fill-current" />}
              </button>
              <button
                type="button"
                onClick={onTimerReset}
                aria-label="Reset timer"
                className={`flex h-7 w-7 items-center justify-center rounded-full ${subtleBtn}`}
              >
                <RotateCcw className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>

          {/* System Quick Sliders */}
          <div className={`flex flex-col gap-2 rounded-2xl px-3 py-2.5 ${surfaceCard}`}>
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
        </div>
      )}
    </div>
  );
}
