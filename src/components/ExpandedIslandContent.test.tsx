import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { createInitialPreviewSnapshot, EMPTY_MEDIA } from '../bridge/nativeBridge';
import { ExpandedIslandContent } from './ExpandedIslandContent';

describe('ExpandedIslandContent', () => {
  it('omits Tray tab and renders quick Wi-Fi & Bluetooth pills in No-Media view', () => {
    const snapshot = createInitialPreviewSnapshot();
    const onToggleWifi = vi.fn();
    const onToggleBluetooth = vi.fn();
    const onSnipScreen = vi.fn();

    render(
      <ExpandedIslandContent
        theme="dark"
        settings={snapshot.settings}
        media={EMPTY_MEDIA}
        telemetry={snapshot.telemetry}
        clipboardItems={snapshot.clipboardItems}
        activeTab="overview"
        now={new Date(2026, 10, 29, 17, 40, 0)}
        targetWidth={436}
        onSelectTab={vi.fn()}
        onPlayPause={vi.fn()}
        onNext={vi.fn()}
        onPrev={vi.fn()}
        onSeek={vi.fn()}
        onCopyTrack={vi.fn()}
        onVolumeChange={vi.fn()}
        onToggleMute={vi.fn()}
        onBrightnessChange={vi.fn()}
        onToggleWifi={onToggleWifi}
        onToggleBluetooth={onToggleBluetooth}
        onToggleWindowsTheme={vi.fn()}
        onOpenSettings={vi.fn()}
        onOpenWindowsSettingsPage={vi.fn()}
        onCopyClipboardItem={vi.fn()}
        onDeleteClipboardItem={vi.fn()}
        onClearClipboard={vi.fn()}
        onSnipScreen={onSnipScreen}
        onScratchpadChange={vi.fn()}
        onToggleFocusGuard={vi.fn()}
      />
    );

    expect(screen.queryByRole('tab', { name: /Tray/i })).not.toBeInTheDocument();
    expect(screen.getByText('No Media Playing')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /Wi-Fi/i }));
    expect(onToggleWifi).toHaveBeenCalledTimes(1);

    fireEvent.click(screen.getByRole('button', { name: /Bluetooth/i }));
    expect(onToggleBluetooth).toHaveBeenCalledTimes(1);

    fireEvent.click(screen.getByRole('button', { name: /Snip/i }));
    expect(onSnipScreen).toHaveBeenCalledTimes(1);
  });

  it('renders Clips and Controls tabs with system quick settings and no stopwatch/timer', () => {
    const snapshot = createInitialPreviewSnapshot();
    const onCopyClip = vi.fn();
    const onToggleWifi = vi.fn();
    const onToggleBluetooth = vi.fn();
    const onToggleWindowsTheme = vi.fn();
    const onOpenWindowsSettingsPage = vi.fn();
    const onSnip = vi.fn();

    const { rerender } = render(
      <ExpandedIslandContent
        theme="dark"
        settings={snapshot.settings}
        media={snapshot.media}
        telemetry={snapshot.telemetry}
        clipboardItems={snapshot.clipboardItems}
        activeTab="clipboard"
        now={new Date(2026, 10, 29, 17, 40, 0)}
        targetWidth={436}
        onSelectTab={vi.fn()}
        onPlayPause={vi.fn()}
        onNext={vi.fn()}
        onPrev={vi.fn()}
        onSeek={vi.fn()}
        onCopyTrack={vi.fn()}
        onVolumeChange={vi.fn()}
        onToggleMute={vi.fn()}
        onBrightnessChange={vi.fn()}
        onToggleWifi={onToggleWifi}
        onToggleBluetooth={onToggleBluetooth}
        onToggleWindowsTheme={onToggleWindowsTheme}
        onOpenSettings={vi.fn()}
        onOpenWindowsSettingsPage={onOpenWindowsSettingsPage}
        onCopyClipboardItem={onCopyClip}
        onDeleteClipboardItem={vi.fn()}
        onClearClipboard={vi.fn()}
        onSnipScreen={onSnip}
        onScratchpadChange={vi.fn()}
        onToggleFocusGuard={vi.fn()}
      />
    );

    const firstClip = snapshot.clipboardItems[0];
    if (!firstClip) throw new Error('Expected sample clipboard item');
    fireEvent.click(screen.getByText(firstClip.preview));
    expect(onCopyClip).toHaveBeenCalledTimes(1);

    rerender(
      <ExpandedIslandContent
        theme="dark"
        settings={snapshot.settings}
        media={snapshot.media}
        telemetry={snapshot.telemetry}
        clipboardItems={snapshot.clipboardItems}
        activeTab="tools"
        now={new Date(2026, 10, 29, 17, 40, 0)}
        targetWidth={436}
        onSelectTab={vi.fn()}
        onPlayPause={vi.fn()}
        onNext={vi.fn()}
        onPrev={vi.fn()}
        onSeek={vi.fn()}
        onCopyTrack={vi.fn()}
        onVolumeChange={vi.fn()}
        onToggleMute={vi.fn()}
        onBrightnessChange={vi.fn()}
        onToggleWifi={onToggleWifi}
        onToggleBluetooth={onToggleBluetooth}
        onToggleWindowsTheme={onToggleWindowsTheme}
        onOpenSettings={vi.fn()}
        onOpenWindowsSettingsPage={onOpenWindowsSettingsPage}
        onCopyClipboardItem={onCopyClip}
        onDeleteClipboardItem={vi.fn()}
        onClearClipboard={vi.fn()}
        onSnipScreen={onSnip}
        onScratchpadChange={vi.fn()}
        onToggleFocusGuard={vi.fn()}
      />
    );

    expect(screen.queryByText(/STOPWATCH/i)).not.toBeInTheDocument();
    expect(screen.queryByText(/TIMER/i)).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /Studio-5G/i }));
    expect(onToggleWifi).toHaveBeenCalledTimes(1);

    fireEvent.click(screen.getByRole('button', { name: /Bluetooth/i }));
    expect(onToggleBluetooth).toHaveBeenCalledTimes(1);

    fireEvent.click(screen.getByRole('button', { name: /OS Mode/i }));
    expect(onToggleWindowsTheme).toHaveBeenCalledTimes(1);

    fireEvent.click(screen.getByRole('button', { name: /Snip/i }));
    expect(onSnip).toHaveBeenCalledTimes(1);

    fireEvent.click(screen.getByRole('button', { name: /Win Settings/i }));
    expect(onOpenWindowsSettingsPage).toHaveBeenCalledWith('main');
  });
});
