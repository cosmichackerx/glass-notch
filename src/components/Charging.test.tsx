import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { createInitialPreviewSnapshot } from '../bridge/nativeBridge';
import type { LiveAlert, SystemTelemetry } from '../types/ipc';
import { getPillDimensions } from '../utils/formatters';
import { DEFAULT_SETTINGS, normalizeSettings } from '../utils/settings';
import { ChargingCard, describeChargeEta, formatDuration } from './ChargingCard';
import { ChargingScene } from './ChargingScene';
import { ChargingSettingsSection } from './ChargingSettingsSection';
import { NotchOrchestrator } from './NotchOrchestrator';

const chargingAlert: LiveAlert = { id: 'c1', kind: 'charging', title: 'Charging', valuePercent: 68, createdAt: 0 };

function telemetry(patch: Partial<SystemTelemetry>): SystemTelemetry {
  return { ...createInitialPreviewSnapshot().telemetry, hasBattery: true, isCharging: true, ...patch };
}

describe('charging', () => {
  it('defaults and validates the charging settings', () => {
    expect(normalizeSettings({}).charging).toEqual(DEFAULT_SETTINGS.charging);
    const bad = normalizeSettings({ charging: { ...DEFAULT_SETTINGS.charging, scene: 'rainbow' as never, card: false } });
    expect(bad.charging.scene).toBe('liquid');
    expect(bad.charging.card).toBe(false);
  });

  it('describes the time to full as a clock time and a duration', () => {
    const now = new Date(2026, 0, 1, 13, 50);
    expect(describeChargeEta(telemetry({ minutesToFull: 42, chargeRateW: 20 }), 68, now, '24h')).toBe(
      'Full by 14:32 · 42 min'
    );
    expect(describeChargeEta(telemetry({ minutesToFull: -1, chargeRateW: 0 }), 80, now, '24h')).toBe(
      'Plugged in · charge paused'
    );
    expect(describeChargeEta(telemetry({}), 100, now, '24h')).toMatch(/Topped up/);
    expect(formatDuration(95)).toBe('1 h 35 min');
  });

  it('shows the live level, rate, rapid badge and health on the card', () => {
    const settings = { ...DEFAULT_SETTINGS, reducedMotion: true };
    render(
      <ChargingCard
        alert={chargingAlert}
        settings={settings}
        telemetry={telemetry({ batteryPercent: 71, chargeRateW: 45, minutesToFull: 30, batteryHealthPercent: 93 })}
        now={new Date(2026, 0, 1, 10, 0)}
      />
    );
    expect(screen.getByText('71')).toBeInTheDocument();
    expect(screen.getByText('45.0 W')).toBeInTheDocument();
    expect(screen.getByText('Rapid')).toBeInTheDocument();
    expect(screen.getByText('Health 93%')).toBeInTheDocument();
    expect(screen.getByText(/Full by 10:30/)).toBeInTheDocument();
  });

  it('hides the details row and the ETA when those toggles are off', () => {
    const settings = {
      ...DEFAULT_SETTINGS,
      reducedMotion: true,
      charging: { ...DEFAULT_SETTINGS.charging, details: false, timeToFull: false },
    };
    render(
      <ChargingCard
        alert={chargingAlert}
        settings={settings}
        telemetry={telemetry({ batteryPercent: 50, chargeRateW: 20, minutesToFull: 60, batteryHealthPercent: 90 })}
        now={new Date()}
      />
    );
    expect(screen.queryByText(/W$/)).not.toBeInTheDocument();
    expect(screen.queryByText(/Full by/)).not.toBeInTheDocument();
    expect(screen.getByText('Plugged in')).toBeInTheDocument();
  });

  it('renders every scene', () => {
    for (const scene of ['liquid', 'cells', 'ion', 'trace', 'spectrum', 'comet'] as const) {
      const { unmount } = render(<ChargingScene scene={scene} percent={60} accent="#38BDF8" animate={false} />);
      expect(screen.getByTestId('charging-scene')).toHaveAttribute('data-scene', scene);
      unmount();
    }
  });

  it('opens the island into the charging card for a charging alert', () => {
    const snapshot = createInitialPreviewSnapshot();
    const onDispatch = vi.fn();
    render(<NotchOrchestrator snapshot={snapshot} isNativeHost activeAlert={chargingAlert} onDispatchCommand={onDispatch} />);
    expect(screen.getByTestId('charging-card')).toBeInTheDocument();

    const card = getPillDimensions('standard', 'alert', false, 'outside', 'capsule', 'card');
    const plain = getPillDimensions('standard', 'alert', false, 'outside', 'capsule');
    expect(card.height).toBeGreaterThan(plain.height * 2);
  });

  it('picks a scene and toggles options from Settings, and previews on request', () => {
    const onChange = vi.fn();
    const onPreview = vi.fn();
    render(
      <ChargingSettingsSection
        settings={DEFAULT_SETTINGS}
        telemetry={telemetry({ batteryPercent: 60 })}
        isDark
        cardClass=""
        onChange={onChange}
        onPreview={onPreview}
        renderSwitch={(p) => (
          <button key={p.id} role="switch" aria-checked={p.checked} aria-label={p.label} onClick={() => p.onToggle(!p.checked)} />
        )}
      />
    );
    expect(screen.getAllByRole('radio')).toHaveLength(6);
    fireEvent.click(screen.getByRole('radio', { name: 'Scene: Pulse Trace' }));
    expect(onChange).toHaveBeenLastCalledWith(expect.objectContaining({ scene: 'trace' }));

    fireEvent.click(screen.getByRole('switch', { name: 'Full charge notice' }));
    expect(onChange).toHaveBeenLastCalledWith(expect.objectContaining({ fullAlert: false }));

    fireEvent.click(screen.getByRole('button', { name: /Preview in island/ }));
    expect(onPreview).toHaveBeenCalled();
  });
});
