import type {
  AppSnapshot,
  ClipboardItem,
  HostCommand,
  HostEvent,
  MediaState,
  SystemTelemetry,
} from '../types/ipc';
import { DEFAULT_SETTINGS } from '../utils/settings';

interface WebViewHost {
  postMessage: (message: string) => void;
  addEventListener: (type: 'message', listener: (event: { data: unknown }) => void) => void;
  removeEventListener: (type: 'message', listener: (event: { data: unknown }) => void) => void;
}

declare global {
  interface Window {
    chrome?: {
      webview?: WebViewHost;
    };
  }
}

export function isWebView2Host(): boolean {
  return typeof window !== 'undefined' && typeof window.chrome?.webview?.postMessage === 'function';
}

export function sendHostCommand(command: HostCommand): void {
  const webview = window.chrome?.webview;
  if (!webview) return;
  webview.postMessage(JSON.stringify(command));
}

export function subscribeHostEvents(handler: (event: HostEvent) => void): () => void {
  const webview = window.chrome?.webview;
  if (!webview) return () => undefined;

  const listener = (rawEvent: { data: unknown }) => {
    try {
      const parsed: unknown = typeof rawEvent.data === 'string' ? JSON.parse(rawEvent.data) : rawEvent.data;
      if (parsed && typeof parsed === 'object' && 'type' in parsed) {
        handler(parsed as HostEvent);
      }
    } catch {
      // Ignore malformed host payload rather than crashing UI
    }
  };

  webview.addEventListener('message', listener);
  return () => webview.removeEventListener('message', listener);
}

const SAMPLE_ARTWORK_SVG = encodeURIComponent(`
<svg xmlns="http://www.w3.org/2000/svg" width="160" height="160" viewBox="0 0 160 160">
  <defs>
    <linearGradient id="g1" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0%" stop-color="#0ea5e9"/>
      <stop offset="55%" stop-color="#6366f1"/>
      <stop offset="100%" stop-color="#ec4899"/>
    </linearGradient>
    <radialGradient id="g2" cx="35%" cy="30%" r="65%">
      <stop offset="0%" stop-color="#ffffff" stop-opacity="0.35"/>
      <stop offset="100%" stop-color="#000000" stop-opacity="0"/>
    </radialGradient>
  </defs>
  <rect width="160" height="160" rx="24" fill="url(#g1)"/>
  <rect width="160" height="160" rx="24" fill="url(#g2)"/>
  <circle cx="80" cy="80" r="36" fill="none" stroke="#ffffff" stroke-opacity="0.45" stroke-width="2"/>
  <circle cx="80" cy="80" r="14" fill="#ffffff" fill-opacity="0.88"/>
</svg>`);

export const SAMPLE_MEDIA: MediaState = {
  hasMedia: true,
  isPlaying: true,
  title: 'Midnight City (Glass Mix)',
  artist: 'M83 · Hurry Up, We’re Dreaming',
  album: 'Hurry Up, We’re Dreaming',
  sourceApp: 'Spotify',
  artworkDataUrl: `data:image/svg+xml;utf8,${SAMPLE_ARTWORK_SVG}`,
  positionSec: 94,
  durationSec: 243,
  canSeek: true,
  canNext: true,
  canPrev: true,
};

export const EMPTY_MEDIA: MediaState = {
  hasMedia: false,
  isPlaying: false,
  title: '',
  artist: '',
  album: '',
  sourceApp: '',
  artworkDataUrl: null,
  positionSec: 0,
  durationSec: 0,
  canSeek: false,
  canNext: false,
  canPrev: false,
};

export const INITIAL_PREVIEW_TELEMETRY: SystemTelemetry = {
  hasBattery: true,
  batteryPercent: 84,
  isCharging: true,
  isBatterySaver: false,
  chargeRateW: 32.5,
  minutesToFull: 24,
  batteryHealthPercent: 92,
  wifiAvailable: true,
  wifiRadioOn: true,
  wifiConnected: true,
  wifiSsid: 'Studio-5G',
  wifiSignal: 92,
  bluetoothAvailable: true,
  bluetoothOn: true,
  volumePercent: 64,
  isMuted: false,
  supportsBrightness: true,
  brightnessPercent: 76,
  monitors: [
    { index: 0, name: 'Primary Display (2560×1440)', width: 2560, height: 1440, dpiScale: 1.25, isPrimary: true },
    { index: 1, name: 'External Monitor (1920×1080)', width: 1920, height: 1080, dpiScale: 1.0, isPrimary: false },
  ],
  isFullscreenBlocked: false,
  windowsTheme: 'dark',
  isWindows11: true,
  transparencyEnabled: true,
};

export const SAMPLE_CLIPBOARD_ITEMS: ClipboardItem[] = [
  {
    id: 'clip-1',
    text: 'https://github.com/glass-notch/releases/v1.1.0',
    preview: 'https://github.com/glass-notch/releases/v1.1.0',
    copiedAt: Date.now() - 60_000,
  },
  {
    id: 'clip-2',
    text: 'npm run typecheck && npm run lint && npm run test:run',
    preview: 'npm run typecheck && npm run lint && npm run test:run',
    copiedAt: Date.now() - 180_000,
  },
];

export function createInitialPreviewSnapshot(): AppSnapshot {
  return {
    settings: { ...DEFAULT_SETTINGS, widgets: { ...DEFAULT_SETTINGS.widgets }, alerts: { ...DEFAULT_SETTINGS.alerts } },
    media: { ...SAMPLE_MEDIA },
    telemetry: { ...INITIAL_PREVIEW_TELEMETRY },
    clipboardItems: [...SAMPLE_CLIPBOARD_ITEMS],
    isPaused: false,
    configDir: '%APPDATA%\\GlassNotch',
    appVersion: '1.1.0',
  };
}

export function createInitialNativeSnapshot(): AppSnapshot {
  return {
    settings: { ...DEFAULT_SETTINGS, widgets: { ...DEFAULT_SETTINGS.widgets }, alerts: { ...DEFAULT_SETTINGS.alerts } },
    media: { ...EMPTY_MEDIA },
    telemetry: {
      ...INITIAL_PREVIEW_TELEMETRY,
      hasBattery: false,
      wifiAvailable: false,
      wifiRadioOn: false,
      wifiConnected: false,
      wifiSsid: '',
      wifiSignal: 0,
      bluetoothAvailable: false,
      bluetoothOn: false,
      supportsBrightness: false,
    },
    clipboardItems: [],
    isPaused: false,
    configDir: '%APPDATA%\\GlassNotch',
    appVersion: '1.1.0',
  };
}

export const createInitialSnapshot = createInitialPreviewSnapshot;
