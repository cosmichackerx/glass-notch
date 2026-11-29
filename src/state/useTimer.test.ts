import { act, renderHook } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { useTimer } from './useTimer';

describe('useTimer', () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('counts down when started and stops at zero', () => {
    const { result } = renderHook(() => useTimer());

    act(() => {
      result.current.setPresetMinutes(1);
    });
    expect(result.current.activeSeconds).toBe(60);

    act(() => {
      result.current.toggleRunning();
    });
    expect(result.current.state.running).toBe(true);
    expect(result.current.isActiveBadgeVisible).toBe(true);

    act(() => {
      vi.advanceTimersByTime(60_000);
    });
    expect(result.current.activeSeconds).toBe(0);
    expect(result.current.state.running).toBe(false);
  });

  it('supports stopwatch mode and reset', () => {
    const { result } = renderHook(() => useTimer());

    act(() => {
      result.current.setMode('stopwatch');
    });
    act(() => {
      result.current.toggleRunning();
    });
    act(() => {
      vi.advanceTimersByTime(5000);
    });

    expect(result.current.activeSeconds).toBe(5);
    expect(result.current.isActiveBadgeVisible).toBe(true);

    act(() => {
      result.current.reset();
    });
    expect(result.current.activeSeconds).toBe(0);
    expect(result.current.state.running).toBe(false);
  });
});
