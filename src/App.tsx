import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { AlertKind, AppSnapshot, HostCommand, HostEvent, LiveAlert, NotchSettings, TrayFileItem } from './types/ipc';
import {
  createInitialNativeSnapshot,
  createInitialPreviewSnapshot,
  EMPTY_MEDIA,
  isWebView2Host,
  SAMPLE_MEDIA,
  sendHostCommand,
  subscribeHostEvents,
} from './bridge/nativeBridge';
import { DEFAULT_SETTINGS, normalizeSettings } from './utils/settings';
import { resolveEffectiveTheme } from './utils/formatters';
import { NotchOrchestrator } from './components/NotchOrchestrator';
import { SettingsView } from './components/SettingsView';
import { BrowserPreviewShell } from './preview/BrowserPreviewShell';

export function App() {
  const nativeHost = useMemo(() => isWebView2Host(), []);
  const isSettingsRoute = useMemo(() => window.location.hash.startsWith('#/settings'), []);

  const [snapshot, setSnapshot] = useState<AppSnapshot>(() =>
    nativeHost ? createInitialNativeSnapshot() : createInitialPreviewSnapshot()
  );
  const [activeAlert, setActiveAlert] = useState<LiveAlert | null>(null);
  const alertTimeoutRef = useRef<number | null>(null);

  const pushAlert = useCallback((alert: LiveAlert) => {
    if (alertTimeoutRef.current !== null) {
      window.clearTimeout(alertTimeoutRef.current);
    }
    setActiveAlert(alert);
    alertTimeoutRef.current = window.setTimeout(() => {
      setActiveAlert(null);
    }, 3000);
  }, []);

  useEffect(() => {
    if (!nativeHost) return;

    const unsubscribe = subscribeHostEvents((event: HostEvent) => {
      switch (event.type) {
        case 'state:snapshot':
          setSnapshot({
            ...event.payload,
            settings: normalizeSettings(event.payload.settings),
          });
          break;
        case 'media:update':
          setSnapshot((prev) => ({ ...prev, media: event.payload }));
          break;
        case 'telemetry:update':
          setSnapshot((prev) => ({ ...prev, telemetry: event.payload }));
          break;
        case 'settings:update':
          setSnapshot((prev) => ({ ...prev, settings: normalizeSettings(event.payload) }));
          break;
        case 'tray:update':
          setSnapshot((prev) => ({ ...prev, trayItems: event.payload }));
          break;
        case 'clipboard:update':
          setSnapshot((prev) => ({ ...prev, clipboardItems: event.payload }));
          break;
        case 'alert:push':
          pushAlert(event.payload);
          break;
        case 'ui:command':
          if (event.payload.action === 'paused') {
            setSnapshot((prev) => ({ ...prev, isPaused: Boolean(event.payload.value) }));
          } else {
            window.dispatchEvent(new CustomEvent('glassnotch:uicommand', { detail: event.payload }));
          }
          break;
      }
    });

    sendHostCommand({ type: 'ready' });
    return () => {
      unsubscribe();
      if (alertTimeoutRef.current !== null) {
        window.clearTimeout(alertTimeoutRef.current);
      }
    };
  }, [nativeHost, pushAlert]);

  useEffect(() => {
    if (nativeHost) return;
    const id = window.setInterval(() => {
      setSnapshot((prev) => {
        if (!prev.media.hasMedia || !prev.media.isPlaying) return prev;
        const nextPos = prev.media.positionSec + 1;
        return {
          ...prev,
          media: {
            ...prev.media,
            positionSec: nextPos >= prev.media.durationSec ? 0 : nextPos,
          },
        };
      });
    }, 1000);
    return () => window.clearInterval(id);
  }, [nativeHost]);

  const handleDispatchCommand = useCallback(
    (cmd: HostCommand) => {
      if (nativeHost) {
        sendHostCommand(cmd);
        if (cmd.type === 'settings:save') {
          setSnapshot((prev) => ({ ...prev, settings: normalizeSettings(cmd.settings) }));
        } else if (cmd.type === 'scratchpad:save') {
          setSnapshot((prev) => ({
            ...prev,
            settings: { ...prev.settings, scratchpad: cmd.text },
          }));
        }
        return;
      }

      switch (cmd.type) {
        case 'media:playPause':
          setSnapshot((prev) => ({
            ...prev,
            media: { ...prev.media, isPlaying: !prev.media.isPlaying },
          }));
          break;
        case 'media:next':
        case 'media:prev':
          setSnapshot((prev) => ({
            ...prev,
            media: { ...prev.media, positionSec: 0, isPlaying: true },
          }));
          break;
        case 'media:seek':
          setSnapshot((prev) => ({
            ...prev,
            media: { ...prev.media, positionSec: cmd.positionSec },
          }));
          break;
        case 'media:copyTrack':
          pushAlert({
            id: String(Date.now()),
            kind: 'clipboard',
            title: 'Track Copied',
            subtitle: snapshot.media.title,
            isPositive: true,
            createdAt: Date.now(),
          });
          break;
        case 'volume:set':
          setSnapshot((prev) => ({
            ...prev,
            telemetry: { ...prev.telemetry, volumePercent: cmd.percent, isMuted: cmd.percent === 0 },
          }));
          break;
        case 'volume:toggleMute':
          setSnapshot((prev) => ({
            ...prev,
            telemetry: { ...prev.telemetry, isMuted: !prev.telemetry.isMuted },
          }));
          break;
        case 'brightness:set':
          setSnapshot((prev) => ({
            ...prev,
            telemetry: { ...prev.telemetry, brightnessPercent: cmd.percent },
          }));
          break;
        case 'settings:save':
          setSnapshot((prev) => ({ ...prev, settings: normalizeSettings(cmd.settings) }));
          break;
        case 'settings:reset':
          setSnapshot((prev) => ({ ...prev, settings: { ...DEFAULT_SETTINGS } }));
          break;
        case 'scratchpad:save':
          setSnapshot((prev) => ({
            ...prev,
            settings: { ...prev.settings, scratchpad: cmd.text },
          }));
          break;
        case 'tray:removeItem':
          setSnapshot((prev) => ({
            ...prev,
            trayItems: prev.trayItems.filter((item) => item.id !== cmd.id),
          }));
          break;
        case 'tray:clear':
          setSnapshot((prev) => ({ ...prev, trayItems: [] }));
          break;
        case 'tray:startDrag':
          pushAlert({
            id: String(Date.now()),
            kind: 'tray-drop',
            title: `Dragging ${cmd.paths.length} item${cmd.paths.length === 1 ? '' : 's'}`,
            subtitle: 'Native DoDragDrop active in Windows build',
            createdAt: Date.now(),
          });
          break;
        case 'clipboard:copy':
          pushAlert({
            id: String(Date.now()),
            kind: 'clipboard',
            title: 'Copied to Clipboard',
            subtitle: cmd.text,
            isPositive: true,
            createdAt: Date.now(),
          });
          break;
        case 'clipboard:delete':
          setSnapshot((prev) => ({
            ...prev,
            clipboardItems: prev.clipboardItems.filter((item) => item.id !== cmd.id),
          }));
          break;
        case 'clipboard:clear':
          setSnapshot((prev) => ({ ...prev, clipboardItems: [] }));
          break;
        case 'tools:snip':
          pushAlert({
            id: String(Date.now()),
            kind: 'tray-drop',
            title: 'Screen Snip Ready',
            subtitle: 'Launches Windows Snipping Tool (Win+Shift+S)',
            isPositive: true,
            createdAt: Date.now(),
          });
          break;
      }
    },
    [nativeHost, pushAlert, snapshot.media.title]
  );

  const handlePreviewTriggerAlert = useCallback(
    (kind: AlertKind) => {
      const nowMs = Date.now();
      const map: Record<AlertKind, LiveAlert> = {
        volume: {
          id: String(nowMs),
          kind: 'volume',
          title: 'Volume',
          subtitle: 'Speakers (Realtek Audio)',
          valuePercent: snapshot.telemetry.volumePercent,
          isMuted: snapshot.telemetry.isMuted,
          createdAt: nowMs,
        },
        brightness: {
          id: String(nowMs),
          kind: 'brightness',
          title: 'Display Brightness',
          subtitle: 'Built-in Panel',
          valuePercent: snapshot.telemetry.brightnessPercent,
          createdAt: nowMs,
        },
        power: {
          id: String(nowMs),
          kind: 'power',
          title: snapshot.telemetry.isCharging ? 'Charger Connected' : 'On Battery Power',
          subtitle: `${snapshot.telemetry.batteryPercent}% · Fast Charging`,
          isPositive: snapshot.telemetry.isCharging,
          createdAt: nowMs,
        },
        bluetooth: {
          id: String(nowMs),
          kind: 'bluetooth',
          title: 'Sony WH-1000XM5',
          subtitle: 'Bluetooth Audio Connected',
          isPositive: true,
          createdAt: nowMs,
        },
        'tray-drop': {
          id: String(nowMs),
          kind: 'tray-drop',
          title: 'Added to Quick Tray',
          subtitle: '2 files ready to drag anywhere',
          isPositive: true,
          createdAt: nowMs,
        },
        clipboard: {
          id: String(nowMs),
          kind: 'clipboard',
          title: 'Copied to Clipboard',
          subtitle: 'Snippet saved to Clips',
          isPositive: true,
          createdAt: nowMs,
        },
      };
      pushAlert(map[kind]);
    },
    [pushAlert, snapshot.telemetry]
  );

  const handlePreviewDropFiles = useCallback(
    (files: FileList) => {
      const added: TrayFileItem[] = Array.from(files).map((file, idx) => ({
        id: `${Date.now()}-${idx}`,
        name: file.name,
        path: file.name,
        sizeBytes: file.size,
        extension: file.name.includes('.') ? `.${file.name.split('.').pop() ?? ''}` : '',
        addedAt: Date.now(),
        iconDataUrl: null,
      }));
      setSnapshot((prev) => ({
        ...prev,
        trayItems: [...added, ...prev.trayItems],
      }));
      pushAlert({
        id: String(Date.now()),
        kind: 'tray-drop',
        title: `Added ${added.length} file${added.length === 1 ? '' : 's'} to Tray`,
        subtitle: added[0]?.name,
        isPositive: true,
        createdAt: Date.now(),
      });
    },
    [pushAlert]
  );

  const effectiveTheme = resolveEffectiveTheme(snapshot.settings.theme, snapshot.telemetry.windowsTheme);

  const handleSettingsChange = useCallback(
    (next: NotchSettings) => {
      handleDispatchCommand({ type: 'settings:save', settings: next });
    },
    [handleDispatchCommand]
  );

  if (isSettingsRoute) {
    return (
      <div className="h-screen w-screen overflow-hidden">
        <SettingsView
          settings={snapshot.settings}
          telemetry={snapshot.telemetry}
          theme={effectiveTheme}
          configDir={snapshot.configDir}
          appVersion={snapshot.appVersion}
          isStandaloneWindow={true}
          onChange={handleSettingsChange}
          onReset={() => handleDispatchCommand({ type: 'settings:reset' })}
          onOpenConfigFolder={() => handleDispatchCommand({ type: 'settings:openFolder' })}
        />
      </div>
    );
  }

  if (!nativeHost) {
    return (
      <BrowserPreviewShell
        snapshot={snapshot}
        activeAlert={activeAlert}
        onDispatchCommand={handleDispatchCommand}
        onTriggerAlert={handlePreviewTriggerAlert}
        onToggleMedia={() =>
          setSnapshot((prev) => ({
            ...prev,
            media: prev.media.hasMedia ? { ...EMPTY_MEDIA } : { ...SAMPLE_MEDIA },
          }))
        }
        onToggleDesktopBattery={() =>
          setSnapshot((prev) => ({
            ...prev,
            telemetry: {
              ...prev.telemetry,
              hasBattery: !prev.telemetry.hasBattery,
              supportsBrightness: !prev.telemetry.hasBattery,
            },
          }))
        }
        onPreviewDropFiles={handlePreviewDropFiles}
        onUpdateSettings={handleSettingsChange}
        onResetSettings={() => handleDispatchCommand({ type: 'settings:reset' })}
      />
    );
  }

  return (
    <NotchOrchestrator
      snapshot={snapshot}
      isNativeHost={true}
      activeAlert={activeAlert}
      onDispatchCommand={handleDispatchCommand}
    />
  );
}

export default App;
