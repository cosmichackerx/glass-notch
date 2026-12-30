import { describe, expect, it, vi } from 'vitest';
import { act, fireEvent, render, screen } from '@testing-library/react';
import { createInitialPreviewSnapshot } from '../bridge/nativeBridge';
import type { HostCommand } from '../types/ipc';
import { getPillDimensions } from '../utils/formatters';
import { DEFAULT_SETTINGS, normalizeSettings } from '../utils/settings';
import { GlassSurface } from './GlassSurface';
import { IdleWidgetTicker, availableIdleWidgets, formatRate } from './IdleWidgetTicker';
import { NotchOrchestrator } from './NotchOrchestrator';
import { PrivacyMarks } from './IdlePillContent';
import { GlassStudioSection } from './StudioSettingsSections';
import { QuickLaunchSection } from './QuickLaunchSection';
import { updateAppList } from '../utils/appList';

const sentTypes = (dispatch: ReturnType<typeof vi.fn>) =>
  dispatch.mock.calls.map(([cmd]) => (cmd as HostCommand).type);

describe('glass studio, readouts and live info', () => {
  it('normalizes the new settings and drops unknown values', () => {
    const s = normalizeSettings({
      glass: { ...DEFAULT_SETTINGS.glass, rim: 'neon' as never, glassOpacity: 10, idleWidthAdjust: 500 },
      idleWidgets: { enabled: true, items: ['clock', 'weather' as never, 'clock'], rotateSec: 1, pinned: 'date' },
      quickLaunch: ['calc!App', '', 7 as never, 'calc!App'],
    });
    expect(s.glass.rim).toBe('accent');
    expect(s.glass.glassOpacity).toBe(60);
    expect(s.glass.idleWidthAdjust).toBe(48);
    expect(s.idleWidgets.items).toEqual(['clock']);
    expect(s.idleWidgets.rotateSec).toBe(3);
    expect(s.idleWidgets.pinned).toBe('none'); // pinned must be one of the items
    expect(s.quickLaunch).toEqual(['calc!App']);
  });

  it('applies resting size and open-panel corner tuning to the geometry', () => {
    const tuning = { idleWidthAdjust: 20, idleHeightAdjust: 4, expandedRadius: 36 };
    const base = getPillDimensions('standard', 'idle', false);
    const tuned = getPillDimensions('standard', 'idle', false, 'outside', 'capsule', 'standard', tuning);
    expect(tuned.pillWidth).toBe(base.pillWidth + 20);
    expect(tuned.pillHeight).toBe(base.pillHeight + 4);
    expect(tuned.radius).toBe(Math.round(tuned.pillHeight / 2));
    expect(getPillDimensions('standard', 'expanded', false, 'outside', 'capsule', 'standard', tuning).radius).toBe(36);
  });

  it('only rotates readouts that have something to show', () => {
    const snap = createInitialPreviewSnapshot();
    const settings = { ...snap.settings, idleWidgets: { ...snap.settings.idleWidgets, items: ['clock', 'network', 'battery'] as const } };
    const quiet = { ...snap.telemetry, netDownBps: 1000, netUpBps: 0, hasBattery: false };
    expect(availableIdleWidgets({ ...settings, idleWidgets: { ...settings.idleWidgets, items: ['clock', 'network', 'battery'] } }, quiet)).toEqual(['clock']);
    const busy = { ...quiet, netDownBps: 5 * 1024 * 1024 };
    expect(availableIdleWidgets({ ...settings, idleWidgets: { ...settings.idleWidgets, items: ['clock', 'network'] } }, busy)).toEqual(['clock', 'network']);
    expect(formatRate(842 * 1024)).toBe('842 KB/s');
    expect(formatRate(2.4 * 1024 * 1024)).toBe('2.4 MB/s');
  });

  it('starts with the pinned readout and moves on after the interval', () => {
    vi.useFakeTimers();
    try {
      const snap = createInitialPreviewSnapshot();
      const settings = {
        ...snap.settings,
        reducedMotion: true,
        idleWidgets: { enabled: true, items: ['clock', 'system'] as ('clock' | 'system')[], rotateSec: 4, pinned: 'system' as const },
      };
      render(
        <IdleWidgetTicker settings={settings} telemetry={{ ...snap.telemetry, cpuPercent: 23, memoryPercent: 61 }} now={new Date()} batteryColor="#fff" />
      );
      expect(screen.getByTestId('idle-widget-ticker')).toHaveAttribute('data-widget', 'system');
      expect(screen.getByText(/RAM 61%/)).toBeInTheDocument();
      act(() => {
        vi.advanceTimersByTime(4100);
      });
      expect(screen.getByTestId('idle-widget-ticker')).toHaveAttribute('data-widget', 'clock');
    } finally {
      vi.useRealTimers();
    }
  });

  it('marks microphone and camera use, naming the app', () => {
    const snap = createInitialPreviewSnapshot();
    const { rerender } = render(<PrivacyMarks telemetry={snap.telemetry} enabled />);
    expect(screen.queryByTestId('privacy-marks')).not.toBeInTheDocument();
    rerender(<PrivacyMarks telemetry={{ ...snap.telemetry, micInUse: true, micApp: 'Discord', cameraInUse: true }} enabled />);
    expect(screen.getByRole('img', { name: 'Microphone in use by Discord' })).toBeInTheDocument();
    expect(screen.getByRole('img', { name: 'Camera in use' })).toBeInTheDocument();
    rerender(<PrivacyMarks telemetry={{ ...snap.telemetry, micInUse: true }} enabled={false} />);
    expect(screen.queryByTestId('privacy-marks')).not.toBeInTheDocument();
  });

  it('draws the rim light unless it is set to Plain', () => {
    const props = {
      width: 200,
      height: 34,
      radius: 17,
      themeId: 'dark' as const,
      blurIntensity: 78,
      accentColor: '#38BDF8',
      motionSpeed: 'slow' as const,
      immersiveGlow: false,
      reducedMotion: true,
      isNativeHost: true,
    };
    const { rerender } = render(<GlassSurface {...props} rim="prism">x</GlassSurface>);
    expect((screen.getByTestId('glass-rim').firstElementChild as HTMLElement).style.background).toContain('conic-gradient');
    rerender(<GlassSurface {...props} rim="none">x</GlassSurface>);
    expect(screen.queryByTestId('glass-rim')).not.toBeInTheDocument();
  });

  it('skips tracks on a sideways swipe over the island', () => {
    const snap = createInitialPreviewSnapshot();
    snap.media = { ...snap.media, hasMedia: true, isPlaying: true };
    const dispatch = vi.fn();
    render(<NotchOrchestrator snapshot={snap} isNativeHost activeAlert={null} onDispatchCommand={dispatch} />);
    fireEvent.wheel(screen.getByTestId('glass-notch-surface'), { deltaX: 90, deltaY: 0 });
    expect(sentTypes(dispatch)).toContain('media:next');
    // A vertical wheel is not a swipe
    dispatch.mockClear();
    fireEvent.wheel(screen.getByTestId('glass-notch-surface'), { deltaX: 0, deltaY: 120 });
    expect(sentTypes(dispatch)).not.toContain('media:next');
  });

  it('opens a pinned app from the Apps tab', () => {
    const snap = createInitialPreviewSnapshot();
    const dispatch = vi.fn();
    render(
      <NotchOrchestrator snapshot={snap} isNativeHost forcedMode="expanded" forcedTab="launch" activeAlert={null} onDispatchCommand={dispatch} />
    );
    fireEvent.click(screen.getByRole('button', { name: 'Open Calculator' }));
    expect(dispatch).toHaveBeenCalledWith({ type: 'app:launch', app: 'Microsoft.WindowsCalculator_8wekyb3d8bbwe!App' });
  });

  it('changes rim light and pinned apps from Settings', () => {
    const onChange = vi.fn();
    const settings = { ...DEFAULT_SETTINGS, reducedMotion: true };
    render(
      <>
        <GlassStudioSection settings={settings} isDark cardClass="" onChange={onChange} renderSwitch={() => null} />
        <QuickLaunchSection settings={settings} isDark cardClass="" onChange={onChange} />
      </>
    );
    fireEvent.click(screen.getByRole('radio', { name: 'Rim light: Ember' }));
    expect((onChange.mock.lastCall?.[0] as { glass: { rim: string } }).glass.rim).toBe('ember');
    fireEvent.click(screen.getByRole('radio', { name: 'Bouncy' }));
    expect((onChange.mock.lastCall?.[0] as { glass: { expandFeel: string } }).glass.expandFeel).toBe('bouncy');
    act(() => {
      updateAppList({ installed: [{ id: 'paint!App', name: 'Paint', icon: '' }, { id: 'vs.code', name: 'Visual Studio Code', icon: '' }] });
    });
    expect(screen.getByRole('status')).toHaveTextContent('2 apps found on this PC');
    fireEvent.change(screen.getByRole('searchbox', { name: 'Search installed apps' }), { target: { value: 'code vis' } });
    expect(screen.queryByRole('button', { name: 'Add Paint' })).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Add Visual Studio Code' }));
    expect(onChange).toHaveBeenLastCalledWith({ quickLaunch: [...settings.quickLaunch, 'vs.code'] });
    fireEvent.click(screen.getByRole('button', { name: 'Remove Calculator' }));
    expect(onChange).toHaveBeenLastCalledWith({ quickLaunch: settings.quickLaunch.filter((id) => !id.includes('Calculator')) });
    expect(screen.getByRole('button', { name: 'Rescan' })).toBeEnabled();
  });
});
