import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { createInitialSnapshot } from '../bridge/nativeBridge';
import { ExpandedIslandContent } from './ExpandedIslandContent';

describe('ExpandedIslandContent', () => {
  it('renders Quick Tray items and handles remove and clear actions', () => {
    const snapshot = createInitialSnapshot();
    const onRemove = vi.fn();
    const onClear = vi.fn();

    render(
      <ExpandedIslandContent
        theme="dark"
        settings={snapshot.settings}
        media={snapshot.media}
        telemetry={snapshot.telemetry}
        trayItems={snapshot.trayItems}
        activeTab="tray"
        now={new Date(2026, 10, 29, 17, 40, 0)}
        isDragTarget={false}
        timerState={{
          mode: 'countdown',
          running: false,
          remainingSec: 1500,
          elapsedSec: 0,
          presetSec: 1500,
        }}
        onSelectTab={vi.fn()}
        onPlayPause={vi.fn()}
        onNext={vi.fn()}
        onPrev={vi.fn()}
        onSeek={vi.fn()}
        onVolumeChange={vi.fn()}
        onToggleMute={vi.fn()}
        onBrightnessChange={vi.fn()}
        onOpenSettings={vi.fn()}
        onRemoveTrayItem={onRemove}
        onClearTray={onClear}
        onOpenTrayItem={vi.fn()}
        onStartTrayDrag={vi.fn()}
        onPreviewDropFiles={vi.fn()}
        onTimerModeChange={vi.fn()}
        onTimerPreset={vi.fn()}
        onTimerToggle={vi.fn()}
        onTimerReset={vi.fn()}
      />
    );

    expect(screen.getByText('Q4-Design-Specs.pdf')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Remove Q4-Design-Specs.pdf' }));
    expect(onRemove).toHaveBeenCalledWith('preview-1');

    fireEvent.click(screen.getByRole('button', { name: 'Clear' }));
    expect(onClear).toHaveBeenCalledTimes(1);
  });
});
