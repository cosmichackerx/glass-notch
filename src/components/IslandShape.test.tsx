import { describe, expect, it, vi } from 'vitest';
import { act, fireEvent, render, screen } from '@testing-library/react';
import { ORB_DWELL_MS } from './OrbCarousel';
import { createInitialPreviewSnapshot } from '../bridge/nativeBridge';
import { getPillDimensions } from '../utils/formatters';
import { normalizeSettings } from '../utils/settings';
import { IslandShapePicker } from './IslandShapePicker';
import { NotchOrchestrator } from './NotchOrchestrator';

describe('island shapes', () => {
  it('keeps the floating capsule as the default and rejects unknown shapes', () => {
    expect(normalizeSettings({}).islandShape).toBe('capsule');
    expect(normalizeSettings({ islandShape: 'triangle' as never }).islandShape).toBe('capsule');
    expect(normalizeSettings({ islandShape: 'ledge' }).islandShape).toBe('ledge');
  });

  it('marks only edge shapes as docked and widens the footprint by their fillets', () => {
    const capsule = getPillDimensions('standard', 'idle', false, 'outside', 'capsule');
    const flush = getPillDimensions('standard', 'idle', false, 'outside', 'flush');
    const ledge = getPillDimensions('standard', 'idle', false, 'outside', 'ledge');

    expect(capsule.docked).toBe(false);
    expect(flush.docked).toBe(true);
    expect(flush.earRadius).toBeGreaterThan(0);
    expect(flush.width).toBe(flush.pillWidth + flush.earRadius * 2);
    expect(ledge.docked).toBe(true);
    expect(ledge.pillWidth).toBeGreaterThan(capsule.pillWidth);
  });

  it('gives the small resting shapes compact idle sizes but a normal expanded panel', () => {
    const orb = getPillDimensions('standard', 'idle', true, 'outside', 'orb');
    expect(orb.pillWidth).toBe(orb.pillHeight);
    expect(orb.externalWings).toBe(false);

    const micro = getPillDimensions('standard', 'idle', false, 'outside', 'micro');
    const capsule = getPillDimensions('standard', 'idle', false, 'outside', 'capsule');
    expect(micro.pillWidth).toBeLessThan(capsule.pillWidth);

    const expandedOrb = getPillDimensions('standard', 'expanded', false, 'outside', 'orb');
    const expandedCapsule = getPillDimensions('standard', 'expanded', false, 'outside', 'capsule');
    expect(expandedOrb.pillWidth).toBe(expandedCapsule.pillWidth);
  });

  it('sends docked geometry to the native host and renders the orb at rest', () => {
    const onDispatch = vi.fn();
    const snapshot = createInitialPreviewSnapshot();
    snapshot.settings = { ...snapshot.settings, islandShape: 'orb' };
    const { rerender } = render(
      <NotchOrchestrator snapshot={snapshot} isNativeHost activeAlert={null} onDispatchCommand={onDispatch} />
    );
    expect(screen.getByTestId('idle-orb')).toBeInTheDocument();

    const flushSnapshot = { ...snapshot, settings: { ...snapshot.settings, islandShape: 'flush' as const } };
    rerender(<NotchOrchestrator snapshot={flushSnapshot} isNativeHost activeAlert={null} onDispatchCommand={onDispatch} />);
    const geometries = onDispatch.mock.calls
      .map(([cmd]) => cmd as { type: string; geometry?: { docked: boolean; earRadius: number } })
      .filter((cmd) => cmd.type === 'window:geometry');
    const last = geometries[geometries.length - 1]?.geometry;
    expect(last?.docked).toBe(true);
    expect(last?.earRadius).toBeGreaterThan(0);
    expect(screen.getAllByTestId('glass-notch-ear')).toHaveLength(2);
  });

  it('orb scrolls through its readouts on its own and with the mouse wheel', () => {
    vi.useFakeTimers();
    try {
      const snapshot = createInitialPreviewSnapshot();
      snapshot.settings = { ...snapshot.settings, islandShape: 'orb', reducedMotion: false };
      render(<NotchOrchestrator snapshot={snapshot} isNativeHost activeAlert={null} onDispatchCommand={vi.fn()} />);
      const orb = () => screen.getByTestId('idle-orb');
      expect(orb()).toHaveAttribute('data-orb-item', 'ring');

      act(() => {
        vi.advanceTimersByTime(ORB_DWELL_MS + 10);
      });
      expect(orb()).toHaveAttribute('data-orb-item', 'time');

      // Wheel down steps forward, wheel up steps back
      act(() => {
        vi.advanceTimersByTime(400);
      });
      fireEvent.wheel(orb(), { deltaY: -100 });
      expect(orb()).toHaveAttribute('data-orb-item', 'ring');
    } finally {
      vi.useRealTimers();
    }
  });

  it('keeps the orb centred: hover keeps it a circle rather than becoming a pill', () => {
    const peek = getPillDimensions('standard', 'hover-peek', true, 'outside', 'orb');
    expect(peek.pillWidth).toBe(peek.pillHeight);
    expect(peek.radius * 2).toBe(peek.pillWidth);
  });

  it('lets the user pick a shape from the settings picker', () => {
    const onChange = vi.fn();
    render(<IslandShapePicker value="capsule" accentColor="#38BDF8" isDark onChange={onChange} />);
    expect(screen.getAllByRole('radio')).toHaveLength(6);
    expect(screen.getByRole('radio', { name: 'Shape: Floating Capsule' })).toHaveAttribute('aria-checked', 'true');

    fireEvent.click(screen.getByRole('radio', { name: 'Shape: Wide Ledge' }));
    expect(onChange).toHaveBeenCalledWith('ledge');
  });
});
