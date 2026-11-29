import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { createInitialSnapshot, EMPTY_MEDIA } from '../bridge/nativeBridge';
import { NotchOrchestrator } from './NotchOrchestrator';

describe('NotchOrchestrator UI states', () => {
  it('renders idle media pill and dispatches play/pause and expansion', () => {
    const onDispatch = vi.fn();
    const snapshot = createInitialSnapshot();

    render(
      <NotchOrchestrator
        snapshot={snapshot}
        isNativeHost={false}
        activeAlert={null}
        onDispatchCommand={onDispatch}
      />
    );

    expect(screen.getByText(snapshot.media.title)).toBeInTheDocument();

    // Click pill to expand
    fireEvent.click(screen.getByTestId('glass-notch-surface'));
    expect(screen.getByRole('tab', { name: 'Now Playing' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Pause' })).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Pause' }));
    expect(onDispatch).toHaveBeenCalledWith({ type: 'media:playPause' });
  });

  it('renders graceful desktop AC fallback when no media and no battery exist', () => {
    const snapshot = createInitialSnapshot();
    snapshot.media = { ...EMPTY_MEDIA };
    snapshot.telemetry = {
      ...snapshot.telemetry,
      hasBattery: false,
      supportsBrightness: false,
    };

    render(
      <NotchOrchestrator
        snapshot={snapshot}
        isNativeHost={false}
        forcedMode="expanded"
        forcedTab="overview"
        activeAlert={null}
        onDispatchCommand={vi.fn()}
      />
    );

    expect(screen.getByText('No Media Playing')).toBeInTheDocument();
    expect(screen.getByText('AC')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('tab', { name: 'Controls' }));
    expect(screen.getByText('External display brightness unavailable')).toBeInTheDocument();
  });

  it('renders live activity alert pill cleanly', () => {
    const snapshot = createInitialSnapshot();

    render(
      <NotchOrchestrator
        snapshot={snapshot}
        isNativeHost={false}
        activeAlert={{
          id: 'a1',
          kind: 'bluetooth',
          title: 'Sony WH-1000XM5',
          subtitle: 'Bluetooth Audio Connected',
          createdAt: Date.now(),
        }}
        onDispatchCommand={vi.fn()}
      />
    );

    expect(screen.getByText('Sony WH-1000XM5')).toBeInTheDocument();
    expect(screen.getByText('Bluetooth Audio Connected')).toBeInTheDocument();
  });

  it('hides notch surface completely when paused', () => {
    const snapshot = createInitialSnapshot();
    snapshot.isPaused = true;

    render(
      <NotchOrchestrator
        snapshot={snapshot}
        isNativeHost={false}
        activeAlert={null}
        onDispatchCommand={vi.fn()}
      />
    );

    expect(screen.queryByTestId('glass-notch-surface')).not.toBeInTheDocument();
  });
});
