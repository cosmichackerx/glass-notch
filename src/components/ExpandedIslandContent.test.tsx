import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { createInitialPreviewSnapshot } from '../bridge/nativeBridge';
import { ExpandedIslandContent } from './ExpandedIslandContent';

describe('ExpandedIslandContent', () => {
  it('renders Quick Tray items and handles remove and clear actions', () => {
    const snapshot = createInitialPreviewSnapshot();
    const onRemove = vi.fn();
    const onClear = vi.fn();

    render(
      <ExpandedIslandContent
        theme="dark"
        settings={snapshot.settings}
        media={snapshot.media}
        telemetry={snapshot.telemetry}
        trayItems={snapshot.trayItems}
        clipboardItems={snapshot.clipboardItems}
        activeTab="tray"
        now={new Date(2026, 10, 29, 17, 40, 0)}
        isDragTarget={false}
        onSelectTab={vi.fn()}
        onPlayPause={vi.fn()}
        onNext={vi.fn()}
        onPrev={vi.fn()}
        onSeek={vi.fn()}
        onCopyTrack={vi.fn()}
        onVolumeChange={vi.fn()}
        onToggleMute={vi.fn()}
        onBrightnessChange={vi.fn()}
        onOpenSettings={vi.fn()}
        onRemoveTrayItem={onRemove}
        onClearTray={onClear}
        onOpenTrayItem={vi.fn()}
        onStartTrayDrag={vi.fn()}
        onPreviewDropFiles={vi.fn()}
        onCopyClipboardItem={vi.fn()}
        onDeleteClipboardItem={vi.fn()}
        onClearClipboard={vi.fn()}
        onSnipScreen={vi.fn()}
        onScratchpadChange={vi.fn()}
        onToggleFocusGuard={vi.fn()}
        onToggleHighContrast={vi.fn()}
      />
    );

    expect(screen.getByText('Q4-Design-Specs.pdf')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Remove Q4-Design-Specs.pdf' }));
    expect(onRemove).toHaveBeenCalledWith('preview-1');

    fireEvent.click(screen.getByRole('button', { name: 'Clear' }));
    expect(onClear).toHaveBeenCalledTimes(1);
  });

  it('renders Clipboard and Tools tabs without any stopwatch/timer', () => {
    const snapshot = createInitialPreviewSnapshot();
    const onCopyClip = vi.fn();
    const onSnip = vi.fn();

    const { rerender } = render(
      <ExpandedIslandContent
        theme="dark"
        settings={snapshot.settings}
        media={snapshot.media}
        telemetry={snapshot.telemetry}
        trayItems={snapshot.trayItems}
        clipboardItems={snapshot.clipboardItems}
        activeTab="clipboard"
        now={new Date(2026, 10, 29, 17, 40, 0)}
        isDragTarget={false}
        onSelectTab={vi.fn()}
        onPlayPause={vi.fn()}
        onNext={vi.fn()}
        onPrev={vi.fn()}
        onSeek={vi.fn()}
        onCopyTrack={vi.fn()}
        onVolumeChange={vi.fn()}
        onToggleMute={vi.fn()}
        onBrightnessChange={vi.fn()}
        onOpenSettings={vi.fn()}
        onRemoveTrayItem={vi.fn()}
        onClearTray={vi.fn()}
        onOpenTrayItem={vi.fn()}
        onStartTrayDrag={vi.fn()}
        onPreviewDropFiles={vi.fn()}
        onCopyClipboardItem={onCopyClip}
        onDeleteClipboardItem={vi.fn()}
        onClearClipboard={vi.fn()}
        onSnipScreen={onSnip}
        onScratchpadChange={vi.fn()}
        onToggleFocusGuard={vi.fn()}
        onToggleHighContrast={vi.fn()}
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
        trayItems={snapshot.trayItems}
        clipboardItems={snapshot.clipboardItems}
        activeTab="tools"
        now={new Date(2026, 10, 29, 17, 40, 0)}
        isDragTarget={false}
        onSelectTab={vi.fn()}
        onPlayPause={vi.fn()}
        onNext={vi.fn()}
        onPrev={vi.fn()}
        onSeek={vi.fn()}
        onCopyTrack={vi.fn()}
        onVolumeChange={vi.fn()}
        onToggleMute={vi.fn()}
        onBrightnessChange={vi.fn()}
        onOpenSettings={vi.fn()}
        onRemoveTrayItem={vi.fn()}
        onClearTray={vi.fn()}
        onOpenTrayItem={vi.fn()}
        onStartTrayDrag={vi.fn()}
        onPreviewDropFiles={vi.fn()}
        onCopyClipboardItem={onCopyClip}
        onDeleteClipboardItem={vi.fn()}
        onClearClipboard={vi.fn()}
        onSnipScreen={onSnip}
        onScratchpadChange={vi.fn()}
        onToggleFocusGuard={vi.fn()}
        onToggleHighContrast={vi.fn()}
      />
    );

    expect(screen.queryByText(/STOPWATCH/i)).not.toBeInTheDocument();
    expect(screen.queryByText(/TIMER/i)).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /Screen Snip/i }));
    expect(onSnip).toHaveBeenCalledTimes(1);
  });
});
