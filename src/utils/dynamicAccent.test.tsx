import { describe, expect, it, vi } from 'vitest';
import { act, renderHook } from '@testing-library/react';
import { createInitialPreviewSnapshot } from '../bridge/nativeBridge';
import { normalizeSettings } from './settings';
import { BEAT_EVENT, DYNAMIC_PALETTE, useDynamicAccent } from './dynamicAccent';

describe('dynamic accent colour', () => {
  const snap = createInitialPreviewSnapshot();
  const playing = { ...snap.media, hasMedia: true, isPlaying: true };

  it('keeps the chosen accent while off', () => {
    const settings = { ...snap.settings, accentColor: '#FB7185' };
    const { result } = renderHook(() => useDynamicAccent(settings, playing));
    act(() => {
      window.dispatchEvent(new Event(BEAT_EVENT));
    });
    expect(result.current).toBe('#FB7185');
  });

  it('moves to the next colour on each beat while music plays', () => {
    const settings = { ...snap.settings, reducedMotion: true, accentColor: DYNAMIC_PALETTE[0], dynamicColor: { enabled: true, mode: 'beat' as const, intervalSec: 60 } };
    const { result } = renderHook(() => useDynamicAccent(settings, playing));
    act(() => {
      window.dispatchEvent(new Event(BEAT_EVENT));
    });
    expect(result.current).toBe(DYNAMIC_PALETTE[1]);
  });

  it('steps on a timer', () => {
    vi.useFakeTimers();
    try {
      const settings = { ...snap.settings, reducedMotion: true, accentColor: DYNAMIC_PALETTE[0], dynamicColor: { enabled: true, mode: 'timed' as const, intervalSec: 15 } };
      const { result } = renderHook(() => useDynamicAccent(settings, snap.media));
      act(() => {
        vi.advanceTimersByTime(15_100);
      });
      expect(result.current).toBe(DYNAMIC_PALETTE[1]);
    } finally {
      vi.useRealTimers();
    }
  });

  it('normalizes the setting', () => {
    expect(normalizeSettings({ dynamicColor: { enabled: true, mode: 'disco' as never, intervalSec: 1 } }).dynamicColor).toEqual({
      enabled: true,
      mode: 'timed',
      intervalSec: 10,
    });
  });
});
