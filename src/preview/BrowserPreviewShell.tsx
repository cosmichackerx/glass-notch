import { useState } from 'react';
import {
  BatteryCharging,
  Bluetooth,
  Disc3,
  Laptop,
  Monitor,
  Settings,
  Sun,
  Volume2,
  VolumeX,
} from 'lucide-react';
import type {
  AlertKind,
  AppSnapshot,
  ExpandedTab,
  HostCommand,
  IslandMode,
  LiveAlert,
  NotchSettings,
  ThemePreference,
} from '../types/ipc';
import { EMPTY_MEDIA, SAMPLE_MEDIA } from '../bridge/nativeBridge';
import { NotchOrchestrator } from '../components/NotchOrchestrator';
import { SettingsView } from '../components/SettingsView';
import { resolveEffectiveTheme } from '../utils/formatters';
import { THEME_OPTIONS } from '../utils/settings';

type WallpaperPreset = 'win11-dark' | 'porcelain-light' | 'aurora-mesh' | 'pure-white';

interface BrowserPreviewShellProps {
  snapshot: AppSnapshot;
  activeAlert: LiveAlert | null;
  onDispatchCommand: (cmd: HostCommand) => void;
  onTriggerAlert: (kind: AlertKind) => void;
  onToggleMedia: () => void;
  onToggleDesktopBattery: () => void;
  onPreviewDropFiles: (files: FileList) => void;
  onUpdateSettings: (next: NotchSettings) => void;
  onResetSettings: () => void;
}

const WALLPAPER_STYLES: Record<WallpaperPreset, { label: string; css: string; isLightBg: boolean }> = {
  'win11-dark': {
    label: 'Windows 11 Bloom (Dark)',
    isLightBg: false,
    css: 'radial-gradient(circle at 60% 35%, #1d4ed8 0%, #0f172a 48%, #020617 100%)',
  },
  'porcelain-light': {
    label: 'Windows 11 Light Bloom',
    isLightBg: true,
    css: 'radial-gradient(circle at 35% 30%, #bae6fd 0%, #e0e7ff 45%, #f8fafc 100%)',
  },
  'aurora-mesh': {
    label: 'Aurora Mesh',
    isLightBg: false,
    css: 'radial-gradient(at 15% 20%, #0ea5e9 0px, transparent 50%), radial-gradient(at 80% 15%, #a855f7 0px, transparent 48%), radial-gradient(at 50% 85%, #ec4899 0px, transparent 52%), #090d16',
  },
  'pure-white': {
    label: 'High-Key White Canvas',
    isLightBg: true,
    css: 'linear-gradient(180deg, #ffffff 0%, #eef2f6 100%)',
  },
};

export function BrowserPreviewShell({
  snapshot,
  activeAlert,
  onDispatchCommand,
  onTriggerAlert,
  onToggleMedia,
  onToggleDesktopBattery,
  onPreviewDropFiles,
  onUpdateSettings,
  onResetSettings,
}: BrowserPreviewShellProps) {
  const [wallpaper, setWallpaper] = useState<WallpaperPreset>('win11-dark');
  const [forcedMode, setForcedMode] = useState<IslandMode | null>(null);
  const [forcedTab, setForcedTab] = useState<ExpandedTab | null>(null);
  const [settingsOpen, setSettingsOpen] = useState(false);

  const effectiveTheme = resolveEffectiveTheme(snapshot.settings.theme, snapshot.telemetry.windowsTheme);
  const wallpaperInfo = WALLPAPER_STYLES[wallpaper];

  const handleCommand = (cmd: HostCommand) => {
    if (cmd.type === 'settings:open') {
      setSettingsOpen(true);
      return;
    }
    if (cmd.type === 'settings:close') {
      setSettingsOpen(false);
      return;
    }
    onDispatchCommand(cmd);
  };

  const applyPresetState = (mode: IslandMode | null, tab: ExpandedTab | null = null) => {
    setForcedMode(mode);
    setForcedTab(tab);
  };

  return (
    <div
      className="relative flex h-screen w-screen flex-col justify-between overflow-hidden"
      style={{ background: wallpaperInfo.css }}
    >
      {/* Top Floating Glass Notch Region */}
      <div className="relative z-40 w-full">
        <NotchOrchestrator
          snapshot={snapshot}
          isNativeHost={false}
          forcedMode={forcedMode}
          forcedTab={forcedTab}
          activeAlert={activeAlert}
          onDispatchCommand={handleCommand}
          onPreviewDropFiles={onPreviewDropFiles}
        />
      </div>

      {/* Simulated Background Desktop Window */}
      <div className="pointer-events-none flex flex-1 items-center justify-center px-6">
        {!settingsOpen ? (
          <div
            className={`pointer-events-auto w-full max-w-2xl rounded-2xl border p-5 backdrop-blur-md transition-colors ${
              wallpaperInfo.isLightBg
                ? 'border-slate-900/10 bg-white/75 text-slate-900 shadow-lg'
                : 'border-white/10 bg-slate-900/55 text-slate-100 shadow-2xl'
            }`}
          >
            <div className="flex items-center justify-between border-b border-current/10 pb-3">
              <div className="flex items-center gap-2">
                <span className="h-3 w-3 rounded-full bg-rose-400" />
                <span className="h-3 w-3 rounded-full bg-amber-400" />
                <span className="h-3 w-3 rounded-full bg-emerald-400" />
                <span className="ml-2 text-xs font-semibold opacity-75">
                  Glass Notch · Interactive UI Preview Studio
                </span>
              </div>
              <button
                type="button"
                onClick={() => setSettingsOpen(true)}
                className="flex items-center gap-1.5 rounded-lg bg-sky-500/20 px-2.5 py-1 text-xs font-semibold text-sky-400 hover:bg-sky-500/30"
              >
                <Settings className="h-3.5 w-3.5" />
                Open Settings
              </button>
            </div>

            <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <div className="mb-1.5 text-[11px] font-semibold uppercase tracking-wider opacity-60">
                  Preview Island States
                </div>
                <div className="flex flex-wrap gap-1.5">
                  <button
                    type="button"
                    onClick={() => applyPresetState(null, null)}
                    className={`rounded-lg px-2.5 py-1 text-xs font-medium ${
                      forcedMode === null ? 'bg-sky-500 text-slate-950' : 'bg-current/10 hover:bg-current/15'
                    }`}
                  >
                    Live Interactive
                  </button>
                  <button
                    type="button"
                    onClick={() => applyPresetState('idle')}
                    className={`rounded-lg px-2.5 py-1 text-xs font-medium ${
                      forcedMode === 'idle' ? 'bg-sky-500 text-slate-950' : 'bg-current/10 hover:bg-current/15'
                    }`}
                  >
                    Idle
                  </button>
                  <button
                    type="button"
                    onClick={() => applyPresetState('hover-peek')}
                    className={`rounded-lg px-2.5 py-1 text-xs font-medium ${
                      forcedMode === 'hover-peek' ? 'bg-sky-500 text-slate-950' : 'bg-current/10 hover:bg-current/15'
                    }`}
                  >
                    Hover Peek
                  </button>
                  <button
                    type="button"
                    onClick={() => applyPresetState('expanded', 'overview')}
                    className={`rounded-lg px-2.5 py-1 text-xs font-medium ${
                      forcedMode === 'expanded' && forcedTab === 'overview'
                        ? 'bg-sky-500 text-slate-950'
                        : 'bg-current/10 hover:bg-current/15'
                    }`}
                  >
                    Expanded Media
                  </button>
                  <button
                    type="button"
                    onClick={() => applyPresetState('expanded', 'tray')}
                    className={`rounded-lg px-2.5 py-1 text-xs font-medium ${
                      forcedMode === 'expanded' && forcedTab === 'tray'
                        ? 'bg-sky-500 text-slate-950'
                        : 'bg-current/10 hover:bg-current/15'
                    }`}
                  >
                    Expanded Tray
                  </button>
                  <button
                    type="button"
                    onClick={() => applyPresetState('expanded', 'clipboard')}
                    className={`rounded-lg px-2.5 py-1 text-xs font-medium ${
                      forcedMode === 'expanded' && forcedTab === 'clipboard'
                        ? 'bg-sky-500 text-slate-950'
                        : 'bg-current/10 hover:bg-current/15'
                    }`}
                  >
                    Expanded Clips
                  </button>
                  <button
                    type="button"
                    onClick={() => applyPresetState('expanded', 'tools')}
                    className={`rounded-lg px-2.5 py-1 text-xs font-medium ${
                      forcedMode === 'expanded' && forcedTab === 'tools'
                        ? 'bg-sky-500 text-slate-950'
                        : 'bg-current/10 hover:bg-current/15'
                    }`}
                  >
                    Expanded Tools
                  </button>
                </div>
              </div>

              <div>
                <div className="mb-1.5 text-[11px] font-semibold uppercase tracking-wider opacity-60">
                  Live Activity Alerts & Environments
                </div>
                <div className="flex flex-wrap gap-1.5">
                  <button
                    type="button"
                    onClick={() => {
                      applyPresetState(null);
                      onTriggerAlert('volume');
                    }}
                    className="flex items-center gap-1 rounded-lg bg-current/10 px-2.5 py-1 text-xs font-medium hover:bg-current/15"
                  >
                    <Volume2 className="h-3 w-3" /> Volume
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      applyPresetState(null);
                      onTriggerAlert('brightness');
                    }}
                    className="flex items-center gap-1 rounded-lg bg-current/10 px-2.5 py-1 text-xs font-medium hover:bg-current/15"
                  >
                    <Sun className="h-3 w-3" /> Brightness
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      applyPresetState(null);
                      onTriggerAlert('power');
                    }}
                    className="flex items-center gap-1 rounded-lg bg-current/10 px-2.5 py-1 text-xs font-medium hover:bg-current/15"
                  >
                    <BatteryCharging className="h-3 w-3" /> Charger
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      applyPresetState(null);
                      onTriggerAlert('bluetooth');
                    }}
                    className="flex items-center gap-1 rounded-lg bg-current/10 px-2.5 py-1 text-xs font-medium hover:bg-current/15"
                  >
                    <Bluetooth className="h-3 w-3" /> Bluetooth
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      applyPresetState(null);
                      onTriggerAlert('clipboard');
                    }}
                    className="flex items-center gap-1 rounded-lg bg-current/10 px-2.5 py-1 text-xs font-medium hover:bg-current/15"
                  >
                    <VolumeX className="hidden" /> Clip Copied
                  </button>
                </div>
              </div>
            </div>

            <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-current/10 pt-3">
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={onToggleMedia}
                  className="flex items-center gap-1.5 rounded-lg bg-current/10 px-2.5 py-1 text-xs font-medium hover:bg-current/15"
                >
                  <Disc3 className="h-3.5 w-3.5" />
                  {snapshot.media.hasMedia ? 'Clear Media (Fallback)' : 'Load Sample Media'}
                </button>
                <button
                  type="button"
                  onClick={onToggleDesktopBattery}
                  className="flex items-center gap-1.5 rounded-lg bg-current/10 px-2.5 py-1 text-xs font-medium hover:bg-current/15"
                >
                  {snapshot.telemetry.hasBattery ? (
                    <>
                      <Monitor className="h-3.5 w-3.5" /> Simulate Desktop PC
                    </>
                  ) : (
                    <>
                      <Laptop className="h-3.5 w-3.5" /> Simulate Laptop Battery
                    </>
                  )}
                </button>
                <select
                  aria-label="Notch Theme"
                  value={snapshot.settings.theme}
                  onChange={(e) =>
                    onUpdateSettings({
                      ...snapshot.settings,
                      theme: e.target.value as ThemePreference,
                    })
                  }
                  className="rounded-lg border border-current/15 bg-transparent px-2 py-1 text-xs font-medium"
                >
                  {THEME_OPTIONS.map((t) => (
                    <option key={t.id} value={t.id} className="bg-slate-900 text-slate-100">
                      Theme: {t.label}
                    </option>
                  ))}
                </select>
              </div>

              <select
                aria-label="Wallpaper preset"
                value={wallpaper}
                onChange={(e) => setWallpaper(e.target.value as WallpaperPreset)}
                className="rounded-lg border border-current/15 bg-transparent px-2.5 py-1 text-xs font-medium"
              >
                {Object.entries(WALLPAPER_STYLES).map(([id, info]) => (
                  <option key={id} value={id} className="bg-slate-900 text-slate-100">
                    {info.label}
                  </option>
                ))}
              </select>
            </div>
          </div>
        ) : (
          <div className="pointer-events-auto h-[450px] max-h-[calc(100vh-290px)] w-full max-w-2xl overflow-hidden rounded-2xl border border-white/15 shadow-2xl">
            <SettingsView
              settings={snapshot.settings}
              telemetry={snapshot.telemetry}
              theme={effectiveTheme}
              configDir={snapshot.configDir}
              appVersion={snapshot.appVersion}
              isStandaloneWindow={false}
              onChange={onUpdateSettings}
              onReset={onResetSettings}
              onOpenConfigFolder={() => onDispatchCommand({ type: 'settings:openFolder' })}
              onClose={() => setSettingsOpen(false)}
            />
          </div>
        )}
      </div>

      {/* Simulated Windows 11 Taskbar */}
      <div className="pointer-events-none flex justify-center pb-2">
        <div
          className={`flex items-center gap-3 rounded-full border px-4 py-1.5 text-[11px] font-medium backdrop-blur-md ${
            wallpaperInfo.isLightBg
              ? 'border-slate-900/10 bg-white/70 text-slate-700'
              : 'border-white/10 bg-slate-950/60 text-slate-300'
          }`}
        >
          <span>Media: {snapshot.media.hasMedia ? (snapshot.media.isPlaying ? SAMPLE_MEDIA.sourceApp : 'Paused') : EMPTY_MEDIA.title || 'None'}</span>
          <span>·</span>
          <span>Motion: {snapshot.settings.motionSpeed}</span>
          <span>·</span>
          <span>EQ: {snapshot.settings.equalizerPlacement}</span>
        </div>
      </div>
    </div>
  );
}
