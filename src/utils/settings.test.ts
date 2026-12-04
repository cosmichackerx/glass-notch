import { describe, expect, it } from 'vitest';
import { DEFAULT_SETTINGS, normalizeHexColor, normalizeSettings } from './settings';

describe('settings validation and normalization', () => {
  it('returns default settings for null or undefined input', () => {
    const normalized = normalizeSettings(null);
    expect(normalized).toEqual(DEFAULT_SETTINGS);
    expect(normalized.version).toBe(3);
    expect(normalized.motionSpeed).toBe('slow');
    expect(normalized.equalizerPlacement).toBe('outside');
    expect('quickTray' in normalized.widgets).toBe(false);
    expect('trayDrop' in normalized.alerts).toBe(false);
  });

  it('clamps numeric bounds and rejects invalid enums', () => {
    const normalized = normalizeSettings({
      blurIntensity: 180,
      topOffsetPx: -10,
      hoverDelayMs: 9999,
      accentColor: 'not-a-color',
      monitorIndex: -3,
    });

    expect(normalized.blurIntensity).toBe(100);
    expect(normalized.topOffsetPx).toBe(4);
    expect(normalized.hoverDelayMs).toBe(500);
    expect(normalized.accentColor).toBe('#38BDF8');
    expect(normalized.monitorIndex).toBe(0);
  });

  it('normalizes valid themes, motion speeds, and hex colors', () => {
    const normalized = normalizeSettings({
      theme: 'aurora',
      motionSpeed: 'balanced',
      equalizerPlacement: 'inside',
      textScale: 'large',
      accentColor: ' #a78bfa ',
    });

    expect(normalized.theme).toBe('aurora');
    expect(normalized.motionSpeed).toBe('balanced');
    expect(normalized.equalizerPlacement).toBe('inside');
    expect(normalized.textScale).toBe('large');
    expect(normalized.accentColor).toBe('#A78BFA');
    expect(normalizeHexColor('xyz', '#112233')).toBe('#112233');
  });

  it('preserves partial nested widget and alert toggles', () => {
    const normalized = normalizeSettings({
      widgets: { ...DEFAULT_SETTINGS.widgets, media: false, clipboard: false },
      alerts: { ...DEFAULT_SETTINGS.alerts, bluetooth: false },
    });

    expect(normalized.widgets.media).toBe(false);
    expect(normalized.widgets.clipboard).toBe(false);
    expect(normalized.widgets.tools).toBe(true);
    expect(normalized.alerts.bluetooth).toBe(false);
    expect(normalized.alerts.volume).toBe(true);
  });
});
