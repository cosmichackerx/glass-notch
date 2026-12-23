import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { createInitialPreviewSnapshot } from '../bridge/nativeBridge';
import type { NotchGeometryPayload } from '../types/ipc';
import { getPillDimensions, getWingMetrics } from '../utils/formatters';
import { DEFAULT_SETTINGS, normalizeSettings } from '../utils/settings';
import { NotchOrchestrator } from './NotchOrchestrator';
import { VisualizerSettingsSection } from './VisualizerSettingsSection';

function lastGeometry(dispatch: ReturnType<typeof vi.fn>): NotchGeometryPayload | undefined {
  const calls = dispatch.mock.calls
    .map(([cmd]) => cmd as { type: string; geometry?: NotchGeometryPayload })
    .filter((cmd) => cmd.type === 'window:geometry');
  return calls[calls.length - 1]?.geometry;
}

describe('visualizer and wing geometry', () => {
  it('defaults to the halo and rejects unknown templates or intensities', () => {
    expect(normalizeSettings({}).visualizer).toEqual(DEFAULT_SETTINGS.visualizer);
    const bad = normalizeSettings({
      visualizer: { template: 'lasers' as never, intensity: 'max' as never, onlyWithMedia: false, cycle: { enabled: true, mode: 'beat', intervalSec: 5 }, burst: { enabled: true, style: 'x' as never, frequency: 'x' as never } },
    });
    expect(bad.visualizer).toEqual({
      template: 'halo',
      intensity: 'normal',
      onlyWithMedia: false,
      cycle: { enabled: true, mode: 'beat', intervalSec: 10 },
      burst: { enabled: true, style: 'wave', frequency: 'balanced' },
    });
  });

  it('reserves exactly the space the drawn wings take, at every size', () => {
    for (const size of ['compact', 'standard', 'large'] as const) {
      const d = getPillDimensions(size, 'idle', true, 'outside');
      const w = getWingMetrics(size);
      expect(d.width - d.pillWidth).toBe(2 * (w.wingWidth + w.wingGap));
    }
  });

  it('tells the host the wing size and when the visualizer may play', () => {
    const snapshot = createInitialPreviewSnapshot();
    snapshot.media = { ...snapshot.media, hasMedia: true, isPlaying: true };
    const dispatch = vi.fn();
    const { rerender } = render(
      <NotchOrchestrator snapshot={snapshot} isNativeHost activeAlert={null} onDispatchCommand={dispatch} />
    );
    const geo = lastGeometry(dispatch);
    expect(geo?.wingWidth).toBe(36);
    expect(geo?.wingHeight).toBe(26);
    expect(geo?.visualizerActive).toBe(true);

    // Paused music + "only while music plays" → no visualizer
    const paused = { ...snapshot, media: { ...snapshot.media, isPlaying: false } };
    rerender(<NotchOrchestrator snapshot={paused} isNativeHost activeAlert={null} onDispatchCommand={dispatch} />);
    expect(lastGeometry(dispatch)?.visualizerActive).toBe(false);

    // Template off → never
    const off = { ...snapshot, settings: { ...snapshot.settings, visualizer: { ...snapshot.settings.visualizer, template: 'off' as const } } };
    rerender(<NotchOrchestrator snapshot={off} isNativeHost activeAlert={null} onDispatchCommand={dispatch} />);
    expect(lastGeometry(dispatch)?.visualizerActive).toBe(false);
  });

  it('offers the big-beat burst with its options and a preview', () => {
    const onChange = vi.fn();
    const onPreviewBurst = vi.fn();
    const view = (burst: Partial<typeof DEFAULT_SETTINGS.visualizer.burst>) => (
      <VisualizerSettingsSection
        settings={{ ...DEFAULT_SETTINGS, reducedMotion: true, visualizer: { ...DEFAULT_SETTINGS.visualizer, burst: { ...DEFAULT_SETTINGS.visualizer.burst, ...burst } } }}
        isDark
        cardClass=""
        onChange={onChange}
        onPreviewBurst={onPreviewBurst}
        renderSwitch={(p) => <button key={p.id} role="switch" aria-checked={p.checked} aria-label={p.label} onClick={() => p.onToggle(!p.checked)} />}
      />
    );
    const { rerender } = render(view({}));
    expect(screen.queryByRole('radio', { name: 'Edge thump' })).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('switch', { name: 'Big-beat burst' }));
    expect(onChange).toHaveBeenLastCalledWith(expect.objectContaining({ burst: { enabled: true, style: 'wave', frequency: 'balanced' } }));

    rerender(view({ enabled: true }));
    fireEvent.click(screen.getByRole('radio', { name: 'Edge thump' }));
    expect(onChange).toHaveBeenLastCalledWith(expect.objectContaining({ burst: { enabled: true, style: 'edges', frequency: 'balanced' } }));
    for (const [name, style] of [['Skyline', 'skyline'], ['Surprise me', 'random']] as const) {
      fireEvent.click(screen.getByRole('radio', { name }));
      expect(onChange).toHaveBeenLastCalledWith(expect.objectContaining({ burst: { enabled: true, style, frequency: 'balanced' } }));
      expect(normalizeSettings({ visualizer: { ...DEFAULT_SETTINGS.visualizer, burst: { enabled: true, style, frequency: 'rare' } } }).visualizer.burst.style).toBe(style);
    }
    fireEvent.click(screen.getByRole('radio', { name: 'Rare' }));
    expect(onChange).toHaveBeenLastCalledWith(expect.objectContaining({ burst: { enabled: true, style: 'wave', frequency: 'rare' } }));
    fireEvent.click(screen.getByRole('button', { name: 'Try it' }));
    expect(onPreviewBurst).toHaveBeenCalledOnce();
  });

  it('picks a template and intensity from Settings', () => {
    const onChange = vi.fn();
    render(
      <VisualizerSettingsSection
        settings={{ ...DEFAULT_SETTINGS, reducedMotion: true }}
        isDark
        cardClass=""
        onChange={onChange}
        renderSwitch={(p) => <button key={p.id} role="switch" aria-checked={p.checked} aria-label={p.label} onClick={() => p.onToggle(!p.checked)} />}
      />
    );
    expect(screen.getAllByRole('radio', { name: /^Visualizer:/ })).toHaveLength(6);
    fireEvent.click(screen.getByRole('radio', { name: 'Visualizer: Spectrum Skirt' }));
    expect(onChange).toHaveBeenLastCalledWith(expect.objectContaining({ template: 'skirt' }));
    fireEvent.click(screen.getByRole('radio', { name: 'Bold' }));
    expect(onChange).toHaveBeenLastCalledWith(expect.objectContaining({ intensity: 'bold' }));
    fireEvent.click(screen.getByRole('switch', { name: 'Only while music plays' }));
    expect(onChange).toHaveBeenLastCalledWith(expect.objectContaining({ onlyWithMedia: false }));
  });
});
