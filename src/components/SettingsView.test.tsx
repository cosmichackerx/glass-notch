import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { createInitialPreviewSnapshot } from '../bridge/nativeBridge';
import { SettingsView } from './SettingsView';

describe('SettingsView', () => {
  it('updates theme gallery, motion speed, equalizer placement, accent color, and toggles cleanly', () => {
    window.localStorage.removeItem('gn-settings-tab');
    const snapshot = createInitialPreviewSnapshot();
    const onChange = vi.fn();
    const onReset = vi.fn();

    const { rerender } = render(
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

    fireEvent.click(screen.getByRole('button', { name: 'Theme: Aurora' }));
    expect(onChange).toHaveBeenCalledWith(expect.objectContaining({ theme: 'aurora' }));

    fireEvent.change(screen.getByLabelText('Motion Speed'), { target: { value: 'balanced' } });
    expect(onChange).toHaveBeenCalledWith(expect.objectContaining({ motionSpeed: 'balanced' }));

    fireEvent.change(screen.getByLabelText('Compact Equalizer Placement'), { target: { value: 'inside' } });
    expect(onChange).toHaveBeenCalledWith(expect.objectContaining({ equalizerPlacement: 'inside' }));

    fireEvent.click(screen.getByRole('button', { name: 'Aurora Violet' }));
    expect(onChange).toHaveBeenCalledWith(expect.objectContaining({ accentColor: '#A78BFA' }));

    // Each category lives behind its own tab, and the other tabs' controls are not on screen
    expect(screen.queryByRole('switch', { name: /Reduced Motion/i })).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('tab', { name: /Behaviour/i }));
    expect(screen.queryByLabelText('Motion Speed')).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('switch', { name: /Reduced Motion/i }));
    expect(onChange).toHaveBeenCalledWith(expect.objectContaining({ reducedMotion: true }));

    fireEvent.click(screen.getByRole('tab', { name: /Alerts & info/i }));
    expect(screen.getByRole('switch', { name: /Quick Controls & Tools/i })).toBeInTheDocument();
    expect(screen.queryByRole('switch', { name: /Quick Tray/i })).not.toBeInTheDocument();
    expect(screen.queryByRole('switch', { name: /File Drop/i })).not.toBeInTheDocument();

    // Move island: jump spots send a glide command to the host
    const onIslandCommand = vi.fn();
    rerender(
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
        onIslandCommand={onIslandCommand}
      />
    );
    fireEvent.click(screen.getByRole('tab', { name: /Move island/i }));
    expect(screen.getByRole('slider', { name: 'Island joystick' })).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Move island: Bottom right' }));
    expect(onIslandCommand).toHaveBeenCalledWith({ type: 'island:moveTo', fx: 1, fy: 1 });

    fireEvent.click(screen.getByRole('button', { name: /^Reset$/i }));
    expect(onReset).toHaveBeenCalledTimes(1);
    // Role queries over the full settings page are slow in jsdom
  }, 20000);
});
