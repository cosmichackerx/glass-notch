import type { StageCharacter, StageSettings } from '../types/ipc';

/** Frames in a preview strip drawn by scripts/characters/render.mjs. */
export const PREVIEW_FRAMES = 12;

export const STAGE_CHARACTERS: readonly { id: StageCharacter; label: string; preview: string }[] = [
  { id: 'inferno', label: 'Fire Dragon', preview: new URL('../../assets/stage/preview/inferno.png', import.meta.url).href },
  { id: 'shadow', label: 'Shadow Dragon', preview: new URL('../../assets/stage/preview/shadow.png', import.meta.url).href },
  { id: 'azure', label: 'Ice Dragon', preview: new URL('../../assets/stage/preview/azure.png', import.meta.url).href },
  { id: 'jade', label: 'Jade Dragon', preview: new URL('../../assets/stage/preview/jade.png', import.meta.url).href },
  { id: 'ninja', label: 'Ninja', preview: new URL('../../assets/stage/preview/ninja.png', import.meta.url).href },
  { id: 'blade', label: 'Violet Blade', preview: new URL('../../assets/stage/preview/blade.png', import.meta.url).href },
  { id: 'archer', label: 'Elf Archer', preview: new URL('../../assets/stage/preview/archer.png', import.meta.url).href },
  { id: 'luna', label: 'Luna', preview: new URL('../../assets/stage/preview/luna.png', import.meta.url).href },
  { id: 'nova', label: 'Nova', preview: new URL('../../assets/stage/preview/nova.png', import.meta.url).href },
  { id: 'melody', label: 'Melody', preview: new URL('../../assets/stage/preview/melody.png', import.meta.url).href },
  { id: 'clover', label: 'Clover', preview: new URL('../../assets/stage/preview/clover.png', import.meta.url).href },
  { id: 'ren', label: 'Ren', preview: new URL('../../assets/stage/preview/ren.png', import.meta.url).href },
];

export const STAGE_GROUPS: readonly { id: StageSettings['group']; label: string }[] = [
  { id: 'mix', label: 'Mix it up' },
  { id: 'single', label: 'Single' },
  { id: 'duo', label: 'Duo' },
  { id: 'trio', label: 'Combo of 3' },
  { id: 'team', label: 'Whole team' },
];

export const STAGE_CHANGES: readonly { id: StageSettings['change']; label: string }[] = [
  { id: 'beat', label: 'When the beat shifts' },
  { id: 'song', label: 'Every song' },
];

export const DEFAULT_STAGE: StageSettings = { enabled: false, character: 'auto', group: 'mix', change: 'beat', size: 'medium' };

export function normalizeStage(input: Partial<StageSettings> | undefined): StageSettings {
  const d = DEFAULT_STAGE;
  return {
    enabled: input?.enabled ?? d.enabled,
    character: input?.character === 'random' ? 'random' : (STAGE_CHARACTERS.find((c) => c.id === input?.character)?.id ?? d.character),
    group: STAGE_GROUPS.find((g) => g.id === input?.group)?.id ?? d.group,
    change: STAGE_CHANGES.find((c) => c.id === input?.change)?.id ?? d.change,
    size: (['small', 'medium', 'large'] as const).find((s) => s === input?.size) ?? d.size,
  };
}
