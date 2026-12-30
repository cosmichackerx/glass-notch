import { BEAT_EVENT } from './utils/dynamicAccent';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { AlertKind, AppSnapshot, HostCommand, HostEvent, LiveAlert, NotchSettings } from './types/ipc';
import {
  createInitialNativeSnapshot,
  createInitialPreviewSnapshot,
  EMPTY_MEDIA,
  isWebView2Host,
  SAMPLE_MEDIA,
  sendHostCommand,
  subscribeHostEvents,
} from './bridge/nativeBridge';
import { updateAppList } from './utils/appList';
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
    }, alert.durationMs ?? 3000);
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
        case 'clipboard:update':
          setSnapshot((prev) => ({ ...prev, clipboardItems: event.payload }));
          break;
        case 'alert:push':
          pushAlert(event.payload);
          break;
        case 'apps:pinned':
          updateAppList({ pinned: event.payload });
          break;
        case 'apps:list':
          updateAppList({ installed: event.payload.apps, scanning: event.payload.scanning, failed: event.payload.failed });
          break;
        case 'audio:beat':
          window.dispatchEvent(new Event(BEAT_EVENT));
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
        case 'system:toggleWifi':
          setSnapshot((prev) => {
            const nextWifi = !prev.telemetry.wifiRadioOn;
            pushAlert({
              id: String(Date.now()),
              kind: 'wifi',
              title: nextWifi ? 'Wi-Fi Turned On' : 'Wi-Fi Turned Off',
              subtitle: nextWifi ? 'Studio-5G' : 'Radio disabled',
              isPositive: nextWifi,
              createdAt: Date.now(),
            });
            return {
              ...prev,
              telemetry: {
                ...prev.telemetry,
                wifiRadioOn: nextWifi,
                wifiConnected: nextWifi,
              },
            };
          });
          break;
        case 'system:toggleBluetooth':
          setSnapshot((prev) => {
            const nextBt = !prev.telemetry.bluetoothOn;
            pushAlert({
              id: String(Date.now()),
              kind: 'bluetooth',
              title: nextBt ? 'Bluetooth Turned On' : 'Bluetooth Turned Off',
              subtitle: nextBt ? 'Discoverable & active' : 'Radio disabled',
              isPositive: nextBt,
              createdAt: Date.now(),
            });
            return {
              ...prev,
              telemetry: {
                ...prev.telemetry,
                bluetoothOn: nextBt,
              },
            };
          });
          break;
        case 'system:toggleWindowsTheme':
          setSnapshot((prev) => ({
            ...prev,
            telemetry: {
              ...prev.telemetry,
              windowsTheme: prev.telemetry.windowsTheme === 'dark' ? 'light' : 'dark',
            },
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
            kind: 'clipboard',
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
        wifi: {
          id: String(nowMs),
          kind: 'wifi',
          title: 'Wi-Fi Turned On',
          subtitle: 'Connected to Studio-5G',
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
        charging: {
          id: String(nowMs),
          kind: 'charging',
          title: 'Charging',
          valuePercent: snapshot.telemetry.batteryPercent,
          isPositive: true,
          durationMs: 6500,
          createdAt: nowMs,
        },
        charged: {
          id: String(nowMs),
          kind: 'charged',
          title: 'Fully charged',
          subtitle: 'You can unplug anytime',
          valuePercent: 100,
          isPositive: true,
          durationMs: 4200,
          createdAt: nowMs,
        },
        usb: {
          id: String(nowMs),
          kind: 'usb',
          title: 'Backup Drive',
          subtitle: 'Connected as E:',
          isPositive: true,
          createdAt: nowMs,
        },
        privacy: {
          id: String(nowMs),
          kind: 'privacy',
          title: 'Microphone in use',
          subtitle: 'Discord',
          isPositive: false,
          durationMs: 3400,
          createdAt: nowMs,
        },
      };
      pushAlert(map[kind]);
    },
    [pushAlert, snapshot.telemetry]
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
          onResetPosition={nativeHost ? () => handleDispatchCommand({ type: 'window:resetPosition' }) : undefined}
          onIslandCommand={nativeHost ? handleDispatchCommand : undefined}
          onPreviewCharging={
            nativeHost
              ? () => handleDispatchCommand({ type: 'charging:preview' })
              : () => handlePreviewTriggerAlert('charging')
          }
          onPreviewStage={nativeHost ? () => handleDispatchCommand({ type: 'stage:preview' }) : undefined}
          onPreviewBurst={nativeHost ? () => handleDispatchCommand({ type: 'visualizer:previewBurst' }) : undefined}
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
