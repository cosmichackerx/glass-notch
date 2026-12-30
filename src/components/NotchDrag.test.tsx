import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { createInitialPreviewSnapshot } from '../bridge/nativeBridge';
import { NotchOrchestrator } from './NotchOrchestrator';

// jsdom has no PointerEvent; MouseEvent carries button/buttons/screenX the same way
if (typeof window.PointerEvent === 'undefined') {
  (window as unknown as { PointerEvent: typeof MouseEvent }).PointerEvent = MouseEvent;
}

function renderNative() {
  const onDispatch = vi.fn();
  render(
    <NotchOrchestrator
      snapshot={createInitialPreviewSnapshot()}
      isNativeHost
      activeAlert={null}
      onDispatchCommand={onDispatch}
    />
  );
  return { onDispatch, surface: screen.getByTestId('glass-notch-surface') };
}

describe('NotchOrchestrator drag gesture', () => {
  it('sends window:dragStart when pressing and moving past the threshold', () => {
    const { onDispatch, surface } = renderNative();
    fireEvent.pointerDown(surface, { button: 0, buttons: 1, screenX: 500, screenY: 10 });
    fireEvent.pointerMove(surface, { buttons: 1, screenX: 502, screenY: 10 });
    expect(onDispatch).not.toHaveBeenCalledWith({ type: 'window:dragStart' });

    fireEvent.pointerMove(surface, { buttons: 1, screenX: 520, screenY: 14 });
    expect(onDispatch).toHaveBeenCalledWith({ type: 'window:dragStart' });
  });

  it('starts a quick drag whose first move already lands outside the pill', () => {
    const { onDispatch, surface } = renderNative();
    fireEvent.pointerDown(surface, { button: 0, buttons: 1, screenX: 500, screenY: 10 });
    fireEvent.pointerMove(document.body, { buttons: 1, screenX: 500, screenY: 140 });
    expect(onDispatch).toHaveBeenCalledWith({ type: 'window:dragStart' });
  });

  it('forgets a press that was released outside the pill', () => {
    const { onDispatch, surface } = renderNative();
    fireEvent.pointerDown(surface, { button: 0, buttons: 1, screenX: 500, screenY: 10 });
    fireEvent.pointerMove(document.body, { buttons: 0, screenX: 500, screenY: 140 });
    fireEvent.pointerMove(document.body, { buttons: 1, screenX: 600, screenY: 200 });
    expect(onDispatch).not.toHaveBeenCalledWith({ type: 'window:dragStart' });
  });

  it('treats a press without movement as a click that expands, not a drag', async () => {
    const { onDispatch, surface } = renderNative();
    fireEvent.pointerDown(surface, { button: 0, buttons: 1, screenX: 500, screenY: 10 });
    fireEvent.pointerUp(surface, { button: 0, screenX: 500, screenY: 10 });
    fireEvent.click(surface);

    expect(onDispatch).not.toHaveBeenCalledWith({ type: 'window:dragStart' });
    expect(await screen.findByRole('tab', { name: 'Now Playing' })).toBeInTheDocument();
  });
});
