import { useCallback, useEffect, useState } from 'react';

export type TimerMode = 'countdown' | 'stopwatch';

export interface TimerState {
  mode: TimerMode;
  running: boolean;
  remainingSec: number;
  elapsedSec: number;
  presetSec: number;
}

export function useTimer() {
  const [state, setState] = useState<TimerState>({
    mode: 'countdown',
    running: false,
    remainingSec: 25 * 60,
    elapsedSec: 0,
    presetSec: 25 * 60,
  });

  useEffect(() => {
    if (!state.running) return;
    const id = window.setInterval(() => {
      setState((prev) => {
        if (!prev.running) return prev;
        if (prev.mode === 'countdown') {
          if (prev.remainingSec <= 1) {
            return { ...prev, remainingSec: 0, running: false };
          }
          return { ...prev, remainingSec: prev.remainingSec - 1 };
        }
        return { ...prev, elapsedSec: prev.elapsedSec + 1 };
      });
    }, 1000);
    return () => window.clearInterval(id);
  }, [state.running]);

  const setMode = useCallback((mode: TimerMode) => {
    setState((prev) => ({ ...prev, mode, running: false }));
  }, []);

  const setPresetMinutes = useCallback((minutes: number) => {
    const secs = Math.max(60, Math.round(minutes * 60));
    setState((prev) => ({
      ...prev,
      mode: 'countdown',
      running: false,
      presetSec: secs,
      remainingSec: secs,
    }));
  }, []);

  const addMinutes = useCallback((minutes: number) => {
    setState((prev) => ({
      ...prev,
      mode: 'countdown',
      remainingSec: Math.max(0, prev.remainingSec + minutes * 60),
    }));
  }, []);

  const toggleRunning = useCallback(() => {
    setState((prev) => {
      if (prev.mode === 'countdown' && prev.remainingSec === 0) {
        return { ...prev, remainingSec: prev.presetSec, running: true };
      }
      return { ...prev, running: !prev.running };
    });
  }, []);

  const reset = useCallback(() => {
    setState((prev) => ({
      ...prev,
      running: false,
      remainingSec: prev.presetSec,
      elapsedSec: 0,
    }));
  }, []);

  const activeSeconds = state.mode === 'countdown' ? state.remainingSec : state.elapsedSec;
  const isActiveBadgeVisible =
    state.running ||
    (state.mode === 'countdown' && state.remainingSec !== state.presetSec) ||
    (state.mode === 'stopwatch' && state.elapsedSec > 0);

  return {
    state,
    activeSeconds,
    isActiveBadgeVisible,
    setMode,
    setPresetMinutes,
    addMinutes,
    toggleRunning,
    reset,
  };
}
