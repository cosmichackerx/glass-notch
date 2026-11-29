import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { createInitialSnapshot } from '../bridge/nativeBridge';
import { SettingsView } from './SettingsView';

describe('SettingsView', () => {
  it('updates theme, accent color, and widget toggles cleanly', () => {
    const snapshot = createInitialSnapshot();
    const onChange = vi.fn();
    const onReset = vi.fn();

    render(
      <SettingsView
        settings={snapshot.settings}
        telemetry={snapshot.telemetry}
        theme="dark"
        configDir={snapshot.configDir}
        appVersion={snapshot.appVersion}
        isStandaloneWindow={true}
        onChange={onChange}
        onReset={onReset}
        onOpenConfigFolder={vi.fn()}
      />
    );

    fireEvent.click(screen.getByRole('button', { name: 'light' }));
    expect(onChange).toHaveBeenCalledWith(expect.objectContaining({ theme: 'light' }));

    fireEvent.click(screen.getByRole('button', { name: 'Aurora Violet' }));
    expect(onChange).toHaveBeenCalledWith(expect.objectContaining({ accentColor: '#A78BFA' }));

    fireEvent.click(screen.getByRole('switch', { name: /Reduced Motion/i }));
    expect(onChange).toHaveBeenCalledWith(expect.objectContaining({ reducedMotion: true }));

    fireEvent.click(screen.getByRole('button', { name: /Reset/i }));
    expect(onReset).toHaveBeenCalledTimes(1);
  });
});
