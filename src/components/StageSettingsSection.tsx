import { Check, PartyPopper, Play, Shuffle, Sparkles } from 'lucide-react';
import type { NotchSettings, StageSettings } from '../types/ipc';
import { PREVIEW_FRAMES, STAGE_CHANGES, STAGE_CHARACTERS, STAGE_GROUPS } from '../utils/stage';

const SIZES = [
  { id: 'small', label: 'Small' },
  { id: 'medium', label: 'Medium' },
  { id: 'large', label: 'Large' },
] as const;

interface StageSettingsSectionProps {
  settings: NotchSettings;
  isDark: boolean;
  cardClass: string;
  onChange: (stage: StageSettings) => void;
  /** Show it for a few seconds now (native host only). */
  onPreview?: () => void;
  renderSwitch: (props: {
    id: string;
    label: string;
    description: string;
    checked: boolean;
    onToggle: (checked: boolean) => void;
  }) => React.ReactNode;
}

/** A character dancing: a strip of frames sliding behind a one-frame window. */
function DancerSprite({ preview, animate }: { preview: string; animate: boolean }) {
  const size = 84;
  return (
    <span aria-hidden="true" className="block shrink-0 overflow-hidden" style={{ width: size, height: size }}>
      <span
        className={`block h-full ${animate ? 'gn-dancer-frames' : ''}`}
        style={{
          width: size * PREVIEW_FRAMES,
          backgroundImage: `url("${preview}")`,
          backgroundSize: '100% 100%',
        }}
      />
    </span>
  );
}

/** The dancers by the clock while music plays. */
export function StageSettingsSection({ settings, isDark, cardClass, onChange, onPreview, renderSwitch }: StageSettingsSectionProps) {
  const stage = settings.stage;
  const accent = settings.accentColor;
  const muted = isDark ? 'text-slate-400' : 'text-slate-600';
  const set = (patch: Partial<StageSettings>) => onChange({ ...stage, ...patch });

  const tile = (id: StageSettings['character'], label: string, picture: React.ReactNode) => {
    const active = stage.enabled && stage.character === id;
    return (
      <button
        key={id}
        type="button"
        role="radio"
        aria-checked={active}
        aria-label={`Dancer: ${label}`}
        onClick={() => set({ enabled: true, character: id })}
        className={`relative flex flex-col items-center rounded-xl border px-1 pb-2 pt-1 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-400 ${
          active
            ? isDark
              ? 'bg-white/[0.08]'
              : 'bg-white shadow-sm'
            : isDark
              ? 'border-white/[0.08] bg-white/[0.03] hover:bg-white/[0.06]'
              : 'border-slate-900/[0.08] bg-white/50 hover:bg-white'
        }`}
        style={active ? { borderColor: accent } : undefined}
      >
        {active && (
          <span className="absolute right-1.5 top-1.5 flex h-4 w-4 items-center justify-center rounded-full" style={{ backgroundColor: accent }}>
            <Check className="h-2.5 w-2.5 text-slate-950" strokeWidth={3} />
          </span>
        )}
        {picture}
        <span className="mt-0.5 text-[11px] font-semibold">{label}</span>
      </button>
    );
  };

  const choice = <T extends string>(label: string, options: readonly { id: T; label: string }[], value: T, onPick: (id: T) => void) => (
    <div className="mt-3 flex flex-wrap items-center justify-between gap-x-4 gap-y-1.5">
      <div className="text-[12px] font-semibold">{label}</div>
      <div role="radiogroup" aria-label={label} className={`flex flex-wrap rounded-xl p-1 ${isDark ? 'bg-black/25' : 'bg-slate-900/[0.06]'}`}>
        {options.map((o) => (
          <button
            key={o.id}
            type="button"
            role="radio"
            aria-checked={value === o.id}
            onClick={() => onPick(o.id)}
            className={`rounded-lg px-3 py-1 text-[11px] font-semibold transition-colors ${
              value === o.id ? (isDark ? 'bg-white/15 text-white' : 'bg-white text-slate-900 shadow-sm') : muted
            }`}
          >
            {o.label}
          </button>
        ))}
      </div>
    </div>
  );
  const special = (Icon: typeof Shuffle) => (
    <span className="flex h-[84px] w-[84px] items-center justify-center">
      <Icon className="h-7 w-7" style={{ color: accent }} />
    </span>
  );

  return (
    <section aria-labelledby="section-stage" className={`rounded-2xl p-4 ${cardClass}`}>
      <div className="mb-1 flex items-center justify-between gap-3">
        <div>
          <h2 id="section-stage" className="flex items-center gap-2 text-[13px] font-semibold">
            <PartyPopper className="h-4 w-4" style={{ color: accent }} />
            Music stage
          </h2>
          <p className={`text-[11px] ${muted}`}>
            Dancers on the taskbar by the clock while music plays. They leave when the music stops or notifications open there.
          </p>
        </div>
        {onPreview && stage.enabled && (
          <button
            type="button"
            onClick={onPreview}
            className={`flex shrink-0 items-center gap-1.5 rounded-full px-3 py-1.5 text-[11px] font-semibold transition-colors ${
              isDark ? 'bg-white/10 hover:bg-white/15' : 'bg-slate-900/[0.08] hover:bg-slate-900/12'
            }`}
          >
            <Play className="h-3 w-3" fill="currentColor" />
            Show it now
          </button>
        )}
      </div>

      {renderSwitch({
        id: 'stage-enabled',
        label: 'Dance by the clock',
        description: 'Only while music plays; hidden in full-screen apps',
        checked: stage.enabled,
        onToggle: (v) => set({ enabled: v }),
      })}

      <div role="radiogroup" aria-label="Dancer" className="mt-2 grid grid-cols-3 gap-2 sm:grid-cols-5">
        {tile('auto', 'Match the song', special(Sparkles))}
        {tile('random', 'Random', special(Shuffle))}
        {STAGE_CHARACTERS.map((c) => tile(c.id, c.label, <DancerSprite preview={c.preview} animate={!settings.reducedMotion} />))}
      </div>
      <p className={`mt-2 text-[11px] ${muted}`}>
        {stage.character === 'random'
          ? 'Quiet songs bring a few dancers with slow moves. Fast songs and big drops can bring the whole team.'
          : stage.character === 'auto'
            ? 'Listens for a moment: dragons and fighters for fast songs, softer characters for calm ones.'
            : 'Slow moves for calm music, jumps and rock moves for fast music.'}
      </p>

      {stage.character === 'random' && (
        <>
          {choice('Who comes', STAGE_GROUPS, stage.group, (group) => set({ group }))}
          {choice('New line-up', STAGE_CHANGES, stage.change, (change) => set({ change }))}
        </>
      )}
      {choice('Size', SIZES, stage.size, (size) => set({ size }))}
    </section>
  );
}
