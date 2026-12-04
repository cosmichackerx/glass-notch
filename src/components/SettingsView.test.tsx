import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { createInitialPreviewSnapshot } from '../bridge/nativeBridge';
import { SettingsView } from './SettingsView';

describe('SettingsView', () => {
  it('updates theme gallery, motion speed, equalizer placement, accent color, and toggles cleanly', () => {
    const snapshot = createInitialPreviewSnapshot();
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

    fireEvent.click(screen.getByRole('button', { name: 'Theme: Aurora' }));
    expect(onChange).toHaveBeenCalledWith(expect.objectContaining({ theme: 'aurora' }));

    fireEvent.change(screen.getByLabelText('Motion Speed'), { target: { value: 'balanced' } });
    expect(onChange).toHaveBeenCalledWith(expect.objectContaining({ motionSpeed: 'balanced' }));

    fireEvent.change(screen.getByLabelText('Compact Equalizer Placement'), { target: { value: 'inside' } });
    expect(onChange).toHaveBeenCalledWith(expect.objectContaining({ equalizerPlacement: 'inside' }));

    fireEvent.click(screen.getByRole('button', { name: 'Aurora Violet' }));
    expect(onChange).toHaveBeenCalledWith(expect.objectContaining({ accentColor: '#A78BFA' }));

    fireEvent.click(screen.getByRole('switch', { name: /Reduced Motion/i }));
    expect(onChange).toHaveBeenCalledWith(expect.objectContaining({ reducedMotion: true }));

    expect(screen.getByRole('switch', { name: /Quick Controls & Tools/i })).toBeInTheDocument();
    expect(screen.queryByRole('switch', { name: /Quick Tray/i })).not.toBeInTheDocument();
    expect(screen.queryByRole('switch', { name: /File Drop/i })).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /Reset/i }));
    expect(onReset).toHaveBeenCalledTimes(1);
  });
});
