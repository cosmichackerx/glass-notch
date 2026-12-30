import { AudioWaveform, Check, Shuffle } from 'lucide-react';
import { useEffect, useState } from 'react';
import type { NotchSettings, VisualizerIntensity, VisualizerSettings, VisualizerTemplate } from '../types/ipc';
import { BURST_STYLE_OPTIONS, VISUALIZER_TEMPLATE_OPTIONS } from '../utils/settings';
import { ChangeScheduleSelect, describeSchedule } from './ChangeScheduleSelect';
import { Segmented } from './StudioSettingsSections';

interface VisualizerSettingsSectionProps {
  settings: NotchSettings;
  isDark: boolean;
  cardClass: string;
  onChange: (visualizer: VisualizerSettings) => void;
  onPreviewBurst?: () => void;
  renderSwitch: (props: {
    id: string;
    label: string;
    description: string;
    checked: boolean;
    onToggle: (checked: boolean) => void;
  }) => React.ReactNode;
}

const BURST_HINT = {
  rare: 'Only standout hits and drops, at least 12 seconds apart',
  balanced: 'Strong hits and drops, at least 6 seconds apart',
  often: 'Any solid beat, at least 3.5 seconds apart',
} as const;

const INTENSITIES: { id: VisualizerIntensity; label: string }[] = [
  { id: 'subtle', label: 'Subtle' },
  { id: 'normal', label: 'Normal' },
  { id: 'bold', label: 'Bold' },
];

/** A fake beat for the thumbnails: a kick every ~0.55s plus wandering mids. */
export function simulatedAudio(t: number) {
  const beatPhase = (t % 0.55) / 0.55;
  const bass = Math.max(0, 1 - beatPhase * 2.2) * 0.85 + 0.12;
  const mid = 0.35 + 0.25 * Math.sin(t * 3.1) + 0.15 * Math.sin(t * 7.3);
  return { bass, mid, beatPhase };
}

function useAnimationClock(enabled: boolean): number {
  const [t, setT] = useState(0);
  useEffect(() => {
    if (!enabled) return;
    let raf = 0;
    let last = 0;
    const start = performance.now();
    const loop = (now: number) => {
      if (now - last > 33) {
        last = now;
        setT((now - start) / 1000);
      }
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, [enabled]);
  return t;
}

const PILL = { x: 38, y: 20, w: 64, h: 18, r: 9 };

function pillRectPath(grow: number) {
  const x = PILL.x - grow;
  const y = PILL.y - grow;
  const w = PILL.w + grow * 2;
  const h = PILL.h + grow * 2;
  const r = PILL.r + grow;
  return `M${x + r} ${y} H${x + w - r} A${r} ${r} 0 0 1 ${x + w - r} ${y + h} H${x + r} A${r} ${r} 0 0 1 ${x + r} ${y} Z`;
}

/** Thumbnail of a template around a mini island, animated from the fake beat. */
function TemplatePreview({ template, accent, t }: { template: VisualizerTemplate; accent: string; t: number }) {
  const { bass, mid, beatPhase } = simulatedAudio(t);
  const cx = PILL.x + PILL.w / 2;
  const cy = PILL.y + PILL.h / 2;
  const fx: React.ReactNode[] = [];

  if (template === 'halo') {
    for (let i = 6; i >= 1; i--) {
      fx.push(
        <path key={i} d={pillRectPath(i * (1.2 + bass * 1.6))} fill="none" stroke={accent} strokeWidth={1.4}
          opacity={(0.25 + bass * 0.6) * 0.45 * Math.pow(1 - i / 7, 1.5)} />
      );
    }
  } else if (template === 'ripple') {
    [0, 0.5].forEach((offset, i) => {
      const p = (beatPhase + offset) % 1;
      fx.push(<path key={i} d={pillRectPath(2 + p * 16)} fill="none" stroke={accent} strokeWidth={1.6 - p} opacity={(1 - p) * 0.8} />);
    });
  } else if (template === 'skirt') {
    // Bars point straight out all the way round, bass at the bottom
    const r = PILL.r + 3;
    const flat = PILL.w - PILL.r * 2;
    const arc = Math.PI * r;
    const total = flat * 2 + arc * 2;
    const bars = 44;
    for (let i = 0; i < bars; i++) {
      const s = (((i + 0.5) / bars) * total + flat / 2) % total;
      const right = s < flat + arc;
      const angle = s < flat ? -Math.PI / 2 : right ? -Math.PI / 2 + (s - flat) / r : s < flat * 2 + arc ? Math.PI / 2 : Math.PI / 2 + (s - flat * 2 - arc) / r;
      const baseX = s < flat ? PILL.x + PILL.r + s : right ? PILL.x + PILL.w - PILL.r : s < flat * 2 + arc ? PILL.x + PILL.w - PILL.r - (s - flat - arc) : PILL.x + PILL.r;
      const nx = Math.cos(angle);
      const ny = Math.sin(angle);
      const d = Math.abs(((i + 0.5) / bars) * 2 - 1);
      const v = (1 - d) * bass * 0.8 + d * mid * 0.6 + 0.1 * Math.sin(t * 9 + i);
      const h = 0.5 + Math.max(0, v) * 13;
      fx.push(
        <line key={i} x1={baseX + nx * r} y1={cy + ny * r} x2={baseX + nx * (r + h)} y2={cy + ny * (r + h)}
          stroke={accent} strokeWidth={2} strokeLinecap="round" opacity={0.85} />
      );
    }
  } else if (template === 'sparks') {
    for (let i = 0; i < 12; i++) {
      const life = ((t * 0.9 + i * 0.137) % 1);
      const angle = (i / 12) * Math.PI * 2;
      const dist = 12 + life * 26;
      fx.push(
        <circle key={i} cx={cx + Math.cos(angle) * dist * 1.6} cy={cy + Math.sin(angle) * dist * 0.75} r={1.3 + bass * 0.6}
          fill={accent} opacity={(1 - life) * 0.9} />
      );
    }
  } else if (template === 'waves') {
    [-1, 1].forEach((side) => {
      [0, 1].forEach((line) => {
        let d = '';
        for (let k = 0; k <= 34; k += 2) {
          const env = Math.pow(1 - k / 34, 1.3);
          const y = cy + Math.sin(k * (0.35 + line * 0.2) + t * (5 + line * 3) * (line ? -1 : 1)) * (2 + mid * 6) * env;
          const x = side < 0 ? PILL.x - 2 - k : PILL.x + PILL.w + 2 + k;
          d += `${k === 0 ? 'M' : 'L'}${x} ${y} `;
        }
        fx.push(<path key={`${side}${line}`} d={d} fill="none" stroke={accent} strokeWidth={line ? 0.9 : 1.4} opacity={line ? 0.45 : 0.9} strokeLinecap="round" />);
      });
    });
  }

  return (
    <svg viewBox="0 0 140 64" className="h-full w-full" aria-hidden="true">
      {fx}
      <rect x={PILL.x} y={PILL.y} width={PILL.w} height={PILL.h} rx={PILL.r} fill="#0B0F17" stroke="rgba(255,255,255,0.14)" />
      <circle cx={PILL.x + 9} cy={cy} r={3} fill={accent} opacity={0.9} />
      <rect x={PILL.x + 16} y={cy - 1.5} width={26} height={3} rx={1.5} fill="rgba(255,255,255,0.55)" />
    </svg>
  );
}

export function VisualizerSettingsSection({ settings, isDark, cardClass, onChange, onPreviewBurst, renderSwitch }: VisualizerSettingsSectionProps) {
  const vis = settings.visualizer;
  const accent = settings.accentColor;
  const muted = isDark ? 'text-slate-400' : 'text-slate-600';
  const set = (patch: Partial<VisualizerSettings>) => onChange({ ...vis, ...patch });
  const t = useAnimationClock(!settings.reducedMotion);

  return (
    <section aria-labelledby="section-visualizer" className={`rounded-2xl p-4 ${cardClass}`}>
      <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 id="section-visualizer" className="flex items-center gap-2 text-[13px] font-semibold">
            <AudioWaveform className="h-4 w-4" style={{ color: accent }} />
            Music Visualizer
          </h2>
          <p className={`text-[11px] ${muted}`}>
            Reacts to what your speakers play: bass, mids and beats. Sound is analysed live and never recorded.
          </p>
        </div>
        <div role="radiogroup" aria-label="Visualizer intensity" className={`flex rounded-full p-0.5 ${isDark ? 'bg-white/[0.06]' : 'bg-slate-900/[0.06]'}`}>
          {INTENSITIES.map((opt) => {
            const active = vis.intensity === opt.id;
            return (
              <button
                key={opt.id}
                type="button"
                role="radio"
                aria-checked={active}
                onClick={() => set({ intensity: opt.id })}
                className="rounded-full px-3 py-1 text-[11px] font-semibold transition-colors"
                style={active ? { backgroundColor: accent, color: '#0B0F17' } : undefined}
              >
                {opt.label}
              </button>
            );
          })}
        </div>
      </div>

      <div role="radiogroup" aria-label="Visualizer template" className="grid grid-cols-2 gap-2 sm:grid-cols-3">
        {VISUALIZER_TEMPLATE_OPTIONS.map((opt) => {
          const active = vis.template === opt.id;
          return (
            <button
              key={opt.id}
              type="button"
              role="radio"
              aria-checked={active}
              aria-label={`Visualizer: ${opt.label}`}
              onClick={() => set({ template: opt.id })}
              className={`relative rounded-xl border p-2 text-left transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-400 ${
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
              <div className="h-[64px] overflow-hidden rounded-lg" style={{ background: 'radial-gradient(120% 100% at 50% 40%, #161c28, #0a0d14)' }}>
                <TemplatePreview template={opt.id} accent={accent} t={t} />
              </div>
              <div className="mt-2 flex items-center justify-between gap-1 px-0.5">
                <div className="min-w-0">
                  <div className="truncate text-[11px] font-semibold">{opt.label}</div>
                  <div className={`truncate text-[9.5px] ${muted}`}>{opt.description}</div>
                </div>
                {active && (
                  <span className="flex h-4 w-4 shrink-0 items-center justify-center rounded-full" style={{ backgroundColor: accent }}>
                    <Check className="h-2.5 w-2.5 text-slate-950" strokeWidth={3} />
                  </span>
                )}
              </div>
            </button>
          );
        })}
      </div>

      <div className="mt-3">
        {renderSwitch({
          id: 'visualizer-media-only',
          label: 'Only while music plays',
          description: 'Off: also react to videos, games and any other sound',
          checked: vis.onlyWithMedia,
          onToggle: (v) => set({ onlyWithMedia: v }),
        })}
        {renderSwitch({
          id: 'visualizer-cycle',
          label: 'Changing effect',
          description: 'Moves through all five effects by itself, starting from the one picked above',
          checked: vis.cycle.enabled,
          onToggle: (v) => set({ cycle: { ...vis.cycle, enabled: v } }),
        })}
        {vis.cycle.enabled && (
          <div className="flex items-center justify-between gap-3 pb-1">
            <span className={`text-[11px] ${muted}`}>
              {vis.cycle.mode === 'beat'
                ? 'Switches on a kick, at most every 2 seconds'
                : describeSchedule(vis.cycle, 'The effect')}
            </span>
            <ChangeScheduleSelect label="Change effect" value={vis.cycle} isDark={isDark} onChange={(cycle) => set({ cycle })} />
          </div>
        )}
        {vis.template !== 'off' &&
          renderSwitch({
            id: 'visualizer-burst',
            label: 'Big-beat burst',
            description: settings.reducedMotion
              ? 'Paused while Reduced motion is on'
              : 'The heaviest beats reach across the whole screen for a second, then it is calm again',
            checked: vis.burst.enabled,
            onToggle: (enabled) => set({ burst: { ...vis.burst, enabled } }),
          })}
        {vis.template !== 'off' && vis.burst.enabled && (
          <div className="pb-1">
            <div role="radiogroup" aria-label="Burst style" className="flex flex-wrap gap-1.5 py-1.5">
              {BURST_STYLE_OPTIONS.map((o) => {
                const active = o.id === vis.burst.style;
                return (
                  <button
                    key={o.id}
                    type="button"
                    role="radio"
                    aria-checked={active}
                    onClick={() => set({ burst: { ...vis.burst, style: o.id } })}
                    className={`flex items-center gap-1.5 rounded-full px-3 py-1.5 text-[11px] font-semibold transition-colors ${
                      active ? '' : isDark ? 'bg-white/[0.06] hover:bg-white/[0.12]' : 'bg-slate-900/[0.06] hover:bg-slate-900/[0.1]'
                    }`}
                    style={active ? { backgroundColor: accent, color: '#0B0F17' } : undefined}
                  >
                    {o.id === 'random' && <Shuffle className="h-3 w-3" aria-hidden="true" />}
                    {o.label}
                  </button>
                );
              })}
            </div>
            <p className={`pb-1 text-[11px] ${muted}`}>{BURST_STYLE_OPTIONS.find((o) => o.id === vis.burst.style)?.description}</p>
            <Segmented
              label="How often"
              value={vis.burst.frequency}
              options={[
                { id: 'rare', label: 'Rare' },
                { id: 'balanced', label: 'Balanced' },
                { id: 'often', label: 'Often' },
              ]}
              accent={accent}
              isDark={isDark}
              onChange={(frequency) => set({ burst: { ...vis.burst, frequency } })}
            />
            <div className="flex items-center justify-between gap-3 pt-1">
              <span className={`text-[11px] ${muted}`}>{BURST_HINT[vis.burst.frequency]}</span>
              {onPreviewBurst && (
                <button
                  type="button"
                  onClick={onPreviewBurst}
                  className="shrink-0 rounded-full px-3 py-1 text-[11px] font-semibold"
                  style={{ backgroundColor: `${accent}22`, color: accent }}
                >
                  Try it
                </button>
              )}
            </div>
          </div>
        )}
      </div>
    </section>
  );
}
