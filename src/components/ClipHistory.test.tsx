import { fireEvent, render, screen, within } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { createInitialPreviewSnapshot } from '../bridge/nativeBridge';
import type { ClipboardItem, ClipStyle, SystemTelemetry } from '../types/ipc';
import { ClipHistory } from './ClipHistory';
import { NotchOrchestrator } from './NotchOrchestrator';

describe('clip styles', () => {
  const items: ClipboardItem[] = Array.from({ length: 20 }, (_, i) => ({ id: `c${i}`, text: `Snippet ${i}`, preview: `Snippet ${i}`, copiedAt: 0 }));

  it.each<ClipStyle>(['list', 'cards', 'compact'])('shows every clip in a scrolling area (%s)', (style) => {
    const onCopy = vi.fn();
    render(
      <ClipHistory items={items} style={style} now={new Date(0)} accentColor="#38BDF8" isDark largeText={false} onStyleChange={vi.fn()} onCopy={onCopy} onDelete={vi.fn()} onClear={vi.fn()} />
    );
    const area = screen.getByTestId('clip-items');
    expect(area).toHaveClass('overflow-y-auto', 'min-h-0');
    fireEvent.click(within(area).getByText('Snippet 19'));
    expect(onCopy).toHaveBeenCalledWith(items[19]);
  });

  it('saves the chosen style', () => {
    const snapshot = createInitialPreviewSnapshot();
    const onDispatch = vi.fn();
    render(<NotchOrchestrator snapshot={snapshot} isNativeHost={false} forcedMode="expanded" forcedTab="clipboard" activeAlert={null} onDispatchCommand={onDispatch} />);
    fireEvent.click(screen.getByRole('radio', { name: 'Cards' }));
    expect(onDispatch).toHaveBeenCalledWith({ type: 'settings:save', settings: { ...snapshot.settings, clipStyle: 'cards' } });
  });
});

describe('missing radios', () => {
  const renderControls = (telemetry: Partial<SystemTelemetry>) => {
    const snapshot = createInitialPreviewSnapshot();
    snapshot.telemetry = { ...snapshot.telemetry, ...telemetry };
    render(<NotchOrchestrator snapshot={snapshot} isNativeHost={false} forcedMode="expanded" forcedTab="tools" activeAlert={null} onDispatchCommand={vi.fn()} />);
  };

  it('hides Bluetooth and Wi-Fi on a PC without them', () => {
    renderControls({ bluetoothAvailable: false, bluetoothOn: false, wifiAvailable: false, wifiRadioOn: false, wifiConnected: false });
    expect(screen.queryByRole('button', { name: /Bluetooth|Wi-Fi/i })).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Snip' })).toBeInTheDocument();
  });

  it('keeps them while they are only switched off', () => {
    renderControls({ bluetoothOn: false, wifiRadioOn: false, wifiConnected: false, wifiSsid: '' });
    expect(screen.getByRole('button', { name: 'Bluetooth' })).toHaveAttribute('aria-pressed', 'false');
    expect(screen.getByRole('button', { name: 'Wi-Fi' })).toHaveAttribute('aria-pressed', 'false');
  });
});
