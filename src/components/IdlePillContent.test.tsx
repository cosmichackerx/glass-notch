import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { createInitialPreviewSnapshot, EMPTY_MEDIA } from '../bridge/nativeBridge';
import { IdlePillContent } from './IdlePillContent';

describe('IdlePillContent', () => {
  it('renders media title and quick play/pause button during hover peek', () => {
    const snapshot = createInitialPreviewSnapshot();
    const onQuickPlayPause = vi.fn();

    render(
      <IdlePillContent
        theme="dark"
        settings={snapshot.settings}
        media={snapshot.media}
        telemetry={snapshot.telemetry}
        trayCount={2}
        isHoverPeek={true}
        now={new Date(2026, 10, 29, 17, 30, 0)}
        onQuickPlayPause={onQuickPlayPause}
      />
    );

    expect(screen.getByText(snapshot.media.title)).toBeInTheDocument();
    expect(screen.getByText(snapshot.media.artist)).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Pause media' }));
    expect(onQuickPlayPause).toHaveBeenCalledTimes(1);
  });

  it('renders clock, tray count, and battery when media is empty', () => {
    const snapshot = createInitialPreviewSnapshot();

    render(
      <IdlePillContent
        theme="light"
        settings={snapshot.settings}
        media={EMPTY_MEDIA}
        telemetry={snapshot.telemetry}
        trayCount={3}
        isHoverPeek={false}
        now={new Date(2026, 10, 29, 17, 30, 0)}
        onQuickPlayPause={vi.fn()}
      />
    );

    expect(screen.getByText('17:30')).toBeInTheDocument();
    expect(screen.getByText('3')).toBeInTheDocument();
    expect(screen.getByText('84%')).toBeInTheDocument();
  });
});
