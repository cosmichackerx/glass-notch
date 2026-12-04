import { describe, expect, it } from 'vitest';
import {
  clampNumber,
  formatClock,
  formatDuration,
  formatFileSize,
  getMotionDurationSec,
  getPillDimensions,
  hexToRgb,
  resolveEffectiveTheme,
  resolveThemeId,
} from './formatters';

describe('formatters', () => {
  it('formats durations across seconds, minutes, and hours', () => {
    expect(formatDuration(0)).toBe('0:00');
    expect(formatDuration(94)).toBe('1:34');
    expect(formatDuration(3665)).toBe('1:01:05');
    expect(formatDuration(-10)).toBe('0:00');
    expect(formatDuration(Number.NaN)).toBe('0:00');
  });

  it('formats 24h and 12h clock strings cleanly', () => {
    const afternoon = new Date(2026, 10, 29, 17, 5, 0);
    const midnight = new Date(2026, 10, 29, 0, 9, 0);

    expect(formatClock(afternoon, '24h')).toBe('17:05');
    expect(formatClock(afternoon, '12h')).toBe('5:05 PM');
    expect(formatClock(midnight, '12h')).toBe('12:09 AM');
  });

  it('formats file sizes into human units', () => {
    expect(formatFileSize(0)).toBe('0 B');
    expect(formatFileSize(512)).toBe('512 B');
    expect(formatFileSize(2048)).toBe('2.0 KB');
    expect(formatFileSize(2_480_120)).toBe('2.4 MB');
  });

  it('clamps out-of-range numbers and handles NaN safely', () => {
    expect(clampNumber(120, 0, 100)).toBe(100);
    expect(clampNumber(-5, 4, 24)).toBe(4);
    expect(clampNumber(Number.NaN, 4, 24)).toBe(4);
  });

  it('computes scaled dimensions and external equalizer wings in compact media mode', () => {
    const idleNoMedia = getPillDimensions('standard', 'idle', false, false, 'outside');
    const idleMediaOutside = getPillDimensions('standard', 'idle', true, false, 'outside');
    const idleMediaInside = getPillDimensions('standard', 'idle', true, false, 'inside');
    const expanded = getPillDimensions('standard', 'expanded', true, false, 'outside');

    expect(idleNoMedia.externalWings).toBe(false);
    expect(idleMediaOutside.externalWings).toBe(true);
    expect(idleMediaOutside.width).toBeGreaterThan(idleMediaOutside.pillWidth);
    expect(idleMediaInside.externalWings).toBe(false);
    expect(expanded.height).toBeGreaterThan(idleNoMedia.height);
    expect(expanded.radius).toBe(28);
  });

  it('resolves theme IDs, motion durations, and parses hex RGB', () => {
    expect(resolveEffectiveTheme('auto', 'light')).toBe('light');
    expect(resolveEffectiveTheme('aurora', 'light')).toBe('dark');
    expect(resolveThemeId('emerald-mist', 'light')).toBe('emerald-mist');
    expect(getMotionDurationSec('slow')).toBeGreaterThan(getMotionDurationSec('snappy'));
    expect(hexToRgb('#38BDF8')).toEqual({ r: 56, g: 189, b: 248 });
    expect(hexToRgb('invalid')).toEqual({ r: 56, g: 189, b: 248 });
  });
});
