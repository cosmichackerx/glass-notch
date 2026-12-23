import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { createInitialPreviewSnapshot } from '../bridge/nativeBridge';
import { NotchOrchestrator } from './NotchOrchestrator';

describe('skip ad', () => {
  const base = createInitialPreviewSnapshot();

  it('offers Skip ad only while the site shows its own skip button', () => {
    const dispatch = vi.fn();
    const playing = { ...base.media, hasMedia: true, isPlaying: true, title: 'Song', sourceApp: 'Edge' };
    const { rerender } = render(<NotchOrchestrator snapshot={{ ...base, media: playing }} onDispatchCommand={dispatch} isNativeHost={false} activeAlert={null} />);
    expect(screen.queryByRole('button', { name: 'Skip ad' })).not.toBeInTheDocument();

    rerender(<NotchOrchestrator snapshot={{ ...base, media: { ...playing, adSkippable: true } }} onDispatchCommand={dispatch} isNativeHost={false} activeAlert={null} />);
    fireEvent.click(screen.getByRole('button', { name: 'Skip ad' }));
    expect(dispatch).toHaveBeenCalledWith({ type: 'media:skipAd' });
  });
});
