import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import type { StageSettings } from '../types/ipc';
import { normalizeSettings } from '../utils/settings';
import { DEFAULT_STAGE } from '../utils/stage';
import { StageSettingsSection } from './StageSettingsSection';

const show = (stage: Partial<StageSettings> = {}) => {
  const onChange = vi.fn();
  render(<StageSettingsSection settings={normalizeSettings({ stage: { ...DEFAULT_STAGE, ...stage } })} isDark cardClass="" onChange={onChange} renderSwitch={() => null} />);
  return onChange;
};

describe('music stage', () => {
  it('is off until a dancer is picked', () => {
    expect(normalizeSettings({}).stage).toEqual({ enabled: false, character: 'auto', group: 'mix', change: 'beat', size: 'medium' });
    const onChange = show();
    expect(screen.queryByRole('radiogroup', { name: 'Who comes' })).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('radio', { name: 'Dancer: Fire Dragon' }));
    expect(onChange).toHaveBeenLastCalledWith({ ...DEFAULT_STAGE, enabled: true, character: 'inferno' });
    fireEvent.click(screen.getByRole('radio', { name: 'Dancer: Random' }));
    expect(onChange).toHaveBeenLastCalledWith({ ...DEFAULT_STAGE, enabled: true, character: 'random' });
  });

  it('lets random mode choose the group and when it changes', () => {
    const onChange = show({ enabled: true, character: 'random' });
    fireEvent.click(screen.getByRole('radio', { name: 'Whole team' }));
    expect(onChange).toHaveBeenLastCalledWith(expect.objectContaining({ character: 'random', group: 'team' }));
    fireEvent.click(screen.getByRole('radio', { name: 'Every song' }));
    expect(onChange).toHaveBeenLastCalledWith(expect.objectContaining({ change: 'song' }));
  });

  it('keeps known values and drops the rest', () => {
    const good: StageSettings = { enabled: true, character: 'ninja', group: 'duo', change: 'song', size: 'large' };
    expect(normalizeSettings({ stage: good }).stage).toEqual(good);
    expect(normalizeSettings({ stage: { enabled: true, character: 'cat', group: 'army', change: 'x', size: 'huge' } as never }).stage).toEqual({ ...DEFAULT_STAGE, enabled: true });
  });
});
