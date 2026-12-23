import { describe, expect, it, vi } from 'vitest';
import { act, render, renderHook, screen } from '@testing-library/react';
import { createInitialPreviewSnapshot } from '../bridge/nativeBridge';
import { GlassSurface } from '../components/GlassSurface';
import type { DisplayProfile } from '../types/ipc';
import { DIM_AFTER_MS, SHIFT_EVERY_MS, STANDARD_LOOK, describeDisplay, resolveDisplayLook, toDisplayP3, useBurnInGuard } from './displayLook';
import { DEFAULT_SETTINGS, normalizeSettings } from './settings';

const laptopLcd: DisplayProfile = { panel: 'lcd', panelSource: 'estimated', isInternal: true, formFactor: 'laptop', refreshHz: 60, maxNits: 270, gamut: 'narrow', sizeInches: 15.5 };
const oled: DisplayProfile = { ...laptopLcd, panel: 'oled', panelSource: 'reported', gamut: 'wide', maxNits: 600 };

describe('display tuning', () => {
  const telemetry = { ...createInitialPreviewSnapshot().telemetry, hasBattery: true, isCharging: true };
  const tuning = DEFAULT_SETTINGS.displayTuning;

  it('picks the look from the screen, the manual choice and the power source', () => {
    expect(resolveDisplayLook(tuning, { ...telemetry, display: laptopLcd })).toEqual({ ...STANDARD_LOOK, vivid: true });
    expect(resolveDisplayLook(tuning, { ...telemetry, display: oled })).toEqual({ ...STANDARD_LOOK, trueBlack: true, wideColor: true, burnInGuard: true });
    expect(resolveDisplayLook({ ...tuning, panel: 'oled' }, { ...telemetry, display: laptopLcd }).trueBlack).toBe(true);
    expect(resolveDisplayLook(tuning, { ...telemetry, isCharging: false, display: laptopLcd }).saveBattery).toBe(true);
    expect(resolveDisplayLook({ ...tuning, auto: false }, { ...telemetry, display: oled })).toEqual(STANDARD_LOOK);
    expect(resolveDisplayLook(tuning, { ...telemetry, display: undefined })).toEqual(STANDARD_LOOK);
  });

  it('describes the screen and normalizes the setting', () => {
    expect(describeDisplay(laptopLcd)).toBe('Laptop · 15.5" built-in LCD · 60 Hz · 270 nits · limited colour');
    expect(toDisplayP3('#FF000080')).toBe('color(display-p3 1.0000 0.0000 0.0000 / 0.502)');
    expect(normalizeSettings({ displayTuning: { ...tuning, panel: 'crt' as never } }).displayTuning).toEqual(tuning);
  });

  it('shifts and dims a resting OLED island, and wakes it on use', () => {
    vi.useFakeTimers();
    try {
      const { result, rerender } = renderHook(({ resting }) => useBurnInGuard(true, resting), { initialProps: { resting: true } });
      act(() => void vi.advanceTimersByTime(SHIFT_EVERY_MS));
      expect(result.current).toEqual({ x: 1, y: 0, dim: false });
      act(() => void vi.advanceTimersByTime(DIM_AFTER_MS - SHIFT_EVERY_MS));
      expect(result.current.dim).toBe(true);
      rerender({ resting: false });
      expect(result.current.dim).toBe(false);
    } finally {
      vi.useRealTimers();
    }
  });

  it('draws true-black glass on OLED', () => {
    render(
      <GlassSurface width={200} height={40} radius={20} themeId="dark" blurIntensity={78} accentColor="#38BDF8" motionSpeed="slow" immersiveGlow={false} reducedMotion isNativeHost look={{ ...STANDARD_LOOK, trueBlack: true }}>
        <span>x</span>
      </GlassSurface>
    );
    expect(screen.getByTestId('glass-notch-surface').style.background).toContain('rgb(0, 0, 0)');
  });
});
