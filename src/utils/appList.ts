import { useSyncExternalStore } from 'react';
import { isWebView2Host, sendHostCommand } from '../bridge/nativeBridge';
import type { InstalledApp } from '../types/ipc';

export interface AppListState {
  /** Names and icons of the pinned apps that are installed. */
  pinned: InstalledApp[];
  /** Everything found on this PC; null until the first scan. */
  installed: InstalledApp[] | null;
  scanning: boolean;
  failed: boolean;
}

/** Stand-ins for the browser preview, which has no PC to scan. */
const SAMPLE_APPS: InstalledApp[] = [
  { id: 'Microsoft.WindowsCalculator_8wekyb3d8bbwe!App', name: 'Calculator', icon: '' },
  { id: 'Microsoft.Windows.Explorer', name: 'File Explorer', icon: '' },
  { id: 'Microsoft.WindowsNotepad_8wekyb3d8bbwe!App', name: 'Notepad', icon: '' },
  { id: 'windows.immersivecontrolpanel_cw5n1h2txyewy!microsoft.windows.immersivecontrolpanel', name: 'Settings', icon: '' },
  { id: 'Microsoft.WindowsTerminal_8wekyb3d8bbwe!App', name: 'Terminal', icon: '' },
];

let state: AppListState = { pinned: [], installed: null, scanning: false, failed: false };
const listeners = new Set<() => void>();

export function updateAppList(patch: Partial<AppListState>): void {
  state = { ...state, ...patch };
  listeners.forEach((notify) => {
    notify();
  });
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function useAppList(): AppListState {
  return useSyncExternalStore(subscribe, () => state);
}

/** Look for installed apps; without `force` a recent result is reused. */
export function requestAppScan(force: boolean): void {
  if (state.scanning) return;
  if (!isWebView2Host()) {
    updateAppList({ installed: SAMPLE_APPS });
    return;
  }
  updateAppList({ scanning: true, failed: false });
  sendHostCommand({ type: 'apps:scan', force });
}

/** What to show for a pinned id: from the pins themselves, or from the last scan while the pins catch up. */
export function findApp(list: AppListState, id: string): InstalledApp | undefined {
  const known = [...list.pinned, ...(list.installed ?? []), ...(isWebView2Host() ? [] : SAMPLE_APPS)];
  return known.find((app) => app.id === id);
}
