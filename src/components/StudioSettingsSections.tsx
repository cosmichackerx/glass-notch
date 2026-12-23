import { Check, LayoutGrid, Music4, Radar, Rocket, Sparkle } from 'lucide-react';
import type { ReactNode } from 'react';
import type {
  ExpandFeel,
  GlassTuning,
  HourlyChime,
  IdleWidgetId,
  IdleWidgetSettings,
  LiveInfoSettings,
  MediaExtras,
  NotchSettings,
  QuickLaunchId,
} from '../types/ipc';
import { IDLE_WIDGET_OPTIONS, QUICK_LAUNCH_OPTIONS, RIM_LIGHT_OPTIONS } from '../utils/settings';
import { rimGradient } from './GlassSurface';
import { QUICK_LAUNCH_ICONS } from './QuickLaunchGrid';
import { ChangeScheduleSelect, describeSchedule } from './ChangeScheduleSelect';

export interface SwitchProps {
  id: string;
  label: string;
  description: string;
  checked: boolean;
  onToggle: (checked: boolean) => void;
}

export interface SectionsProps {
  settings: NotchSettings;
  isDark: boolean;
  cardClass: string;
  onChange: (patch: Partial<NotchSettings>) => void;
  renderSwitch: (props: SwitchProps) => ReactNode;
}

export function SectionTitle({ id, icon, title, hint, accent, muted }: { id: string; icon: ReactNode; title: string; hint: string; accent: string; muted: string }) {
  return (
    <div className="mb-3">
      <h2 id={id} className="flex items-center gap-2 text-[13px] font-semibold">
        <span
          className="flex h-6 w-6 items-center justify-center rounded-lg"
          style={{ backgroundColor: `${accent}22`, color: accent }}
        >
          {icon}
        </span>
        {title}
      </h2>
      <p className={`mt-0.5 pl-8 text-[11px] ${muted}`}>{hint}</p>
    </div>
  );
}

interface RangeProps {
  id: string;
  label: string;
  value: number;
  min: number;
  max: number;
  step?: number;
  format: (v: number) => string;
  accent: string;
  isDark: boolean;
  onChange: (v: number) => void;
}

function RangeRow({ id, label, value, min, max, step = 1, format, accent, isDark, onChange }: RangeProps) {
  const pct = ((value - min) / (max - min)) * 100;
  return (
    <div className="py-1.5">
      <div className="mb-1.5 flex items-center justify-between text-[12px] font-medium">
        <label htmlFor={id}>{label}</label>
        <span className="tabular-nums rounded-md px-1.5 text-[11px] font-semibold" style={{ color: accent, backgroundColor: `${accent}18` }}>
          {format(value)}
        </span>
      </div>
      <input
        id={id}
        type="range"
        min={min}
        max={max}
        step={step}
        value={value}
        onChange={(e) => onChange(Number(e.target.value))}
        className="glass-slider w-full"
        style={{
          background: `linear-gradient(90deg, ${accent} ${pct}%, ${isDark ? 'rgba(255,255,255,0.16)' : 'rgba(15,23,42,0.16)'} ${pct}%)`,
          borderRadius: 9999,
          height: 4,
        }}
      />
    </div>
  );
}

export function Segmented<T extends string>({
  label,
  value,
  options,
  accent,
  isDark,
  onChange,
}: {
  label: string;
  value: T;
  options: { id: T; label: string }[];
  accent: string;
  isDark: boolean;
  onChange: (v: T) => void;
}) {
  return (
    <div className="flex items-center justify-between gap-3 py-1.5">
      <span className="text-[12px] font-medium">{label}</span>
      <div role="radiogroup" aria-label={label} className={`flex rounded-full p-0.5 ${isDark ? 'bg-white/[0.06]' : 'bg-slate-900/[0.06]'}`}>
        {options.map((o) => {
          const active = o.id === value;
          return (
            <button
              key={o.id}
              type="button"
              role="radio"
              aria-checked={active}
              onClick={() => onChange(o.id)}
              className="rounded-full px-2.5 py-1 text-[11px] font-semibold transition-colors"
              style={active ? { backgroundColor: accent, color: '#0B0F17' } : undefined}
            >
              {o.label}
            </button>
          );
        })}
      </div>
    </div>
  );
}

function Chip({ active, accent, isDark, onClick, children, label }: { active: boolean; accent: string; isDark: boolean; onClick: () => void; children: ReactNode; label: string }) {
  return (
    <button
      type="button"
      aria-pressed={active}
      aria-label={label}
      onClick={onClick}
      className={`flex items-center gap-1.5 rounded-xl border px-2.5 py-1.5 text-[11px] font-semibold transition-colors ${
        active ? '' : isDark ? 'border-white/10 hover:bg-white/[0.06]' : 'border-slate-900/10 hover:bg-white'
      }`}
      style={active ? { borderColor: `${accent}AA`, backgroundColor: `${accent}22` } : undefined}
    >
      {children}
    </button>
  );
}

/** Rim light, glass and motion fine-tuning. */
export function GlassStudioSection({ settings, isDark, cardClass, onChange, renderSwitch }: SectionsProps) {
  const g = settings.glass;
  const accent = settings.accentColor;
  const muted = isDark ? 'text-slate-400' : 'text-slate-600';
  const set = (patch: Partial<GlassTuning>) => onChange({ glass: { ...g, ...patch } });

  return (
    <section aria-labelledby="section-glass-studio" className={`rounded-2xl p-4 ${cardClass}`}>
      <SectionTitle id="section-glass-studio" icon={<Sparkle className="h-3.5 w-3.5" />} title="Rim Light & Glass Tuning" hint="Edge light, solidity, size and how the island moves" accent={accent} muted={muted} />

      <div role="radiogroup" aria-label="Rim light" className="mb-3 flex flex-wrap gap-2">
        {RIM_LIGHT_OPTIONS.map((opt) => {
          const active = g.rim === opt.id;
          const grad = rimGradient(opt.id, accent);
          return (
            <button
              key={opt.id}
              type="button"
              role="radio"
              aria-checked={active}
              aria-label={`Rim light: ${opt.label}`}
              onClick={() => set({ rim: opt.id })}
              className={`flex w-[74px] flex-col items-center gap-1.5 rounded-xl border px-1 py-2 transition-colors ${
                active ? '' : isDark ? 'border-white/[0.08] hover:bg-white/[0.05]' : 'border-slate-900/[0.08] hover:bg-white'
              }`}
              style={active ? { borderColor: accent, backgroundColor: `${accent}14` } : undefined}
            >
              {/* A tiny pill wearing the rim */}
              <span className="relative block h-[18px] w-[46px] rounded-full bg-[#0B0F17]" style={{ boxShadow: 'inset 0 0 0 1px rgba(255,255,255,0.12)' }}>
                {grad && (
                  <span
                    className={`gn-rim absolute inset-0 rounded-full ${g.rimMotion && !settings.reducedMotion ? 'gn-rim-spin' : ''}`}
                    style={{ padding: 1.5, background: grad }}
                  />
                )}
              </span>
              <span className="flex items-center gap-1 text-[10.5px] font-semibold">
                {active && <Check className="h-3 w-3" style={{ color: accent }} strokeWidth={3} />}
                {opt.label}
              </span>
            </button>
          );
        })}
      </div>

      <div className={`mb-2 rounded-xl border px-3 py-1 ${isDark ? 'border-white/[0.06]' : 'border-slate-900/[0.08]'}`}>
        {renderSwitch({
          id: 'glass-rim-cycle',
          label: 'Changing rim',
          description: 'Switches between Prism, Lagoon, Ember, Glacier and Accent by itself',
          checked: g.rimCycle.enabled,
          onToggle: (v) => set({ rimCycle: { ...g.rimCycle, enabled: v } }),
        })}
        {g.rimCycle.enabled && (
          <div className="flex items-center justify-between gap-3 pb-2">
            <span className={`text-[11px] ${muted}`}>{describeSchedule(g.rimCycle, 'The rim')}</span>
            <ChangeScheduleSelect label="Change rim" value={g.rimCycle} isDark={isDark} onChange={(rimCycle) => set({ rimCycle })} />
          </div>
        )}
      </div>

      <div className="grid grid-cols-1 gap-x-6 md:grid-cols-2">
        <div>
          {renderSwitch({
            id: 'glass-rim-motion',
            label: 'Circulating rim',
            description: 'The light slowly travels around the edge',
            checked: g.rimMotion,
            onToggle: (v) => set({ rimMotion: v }),
          })}
          <Segmented
            label="Rim weight"
            value={String(g.rimWidth) as '1' | '2' | '3'}
            options={[
              { id: '1', label: 'Hairline' },
              { id: '2', label: 'Medium' },
              { id: '3', label: 'Bold' },
            ]}
            accent={accent}
            isDark={isDark}
            onChange={(v) => set({ rimWidth: Number(v) })}
          />
          <RangeRow id="glass-opacity" label="Glass solidity" value={g.glassOpacity} min={60} max={100} format={(v) => `${v}%`} accent={accent} isDark={isDark} onChange={(v) => set({ glassOpacity: v })} />
          <RangeRow id="glass-expanded-radius" label="Open panel corners" value={g.expandedRadius} min={16} max={40} format={(v) => `${v} px`} accent={accent} isDark={isDark} onChange={(v) => set({ expandedRadius: v })} />
        </div>
        <div>
          <RangeRow id="glass-idle-width" label="Resting width" value={g.idleWidthAdjust} min={-24} max={48} step={2} format={(v) => (v > 0 ? `+${v} px` : `${v} px`)} accent={accent} isDark={isDark} onChange={(v) => set({ idleWidthAdjust: v })} />
          <RangeRow id="glass-idle-height" label="Resting height" value={g.idleHeightAdjust} min={-4} max={8} format={(v) => (v > 0 ? `+${v} px` : `${v} px`)} accent={accent} isDark={isDark} onChange={(v) => set({ idleHeightAdjust: v })} />
          <Segmented<ExpandFeel>
            label="Opening feel"
            value={g.expandFeel}
            options={[
              { id: 'glide', label: 'Glide' },
              { id: 'spring', label: 'Spring' },
              { id: 'bouncy', label: 'Bouncy' },
            ]}
            accent={accent}
            isDark={isDark}
            onChange={(v) => set({ expandFeel: v })}
          />
          {renderSwitch({
            id: 'glass-nudge',
            label: 'Nudge on alerts',
            description: 'A small sideways shake when something pops up',
            checked: g.nudgeOnAlert,
            onToggle: (v) => set({ nudgeOnAlert: v }),
          })}
        </div>
      </div>
    </section>
  );
}

/** Rotating readouts in the resting island. */
export function IdleReadoutsSection({ settings, isDark, cardClass, onChange, renderSwitch }: SectionsProps) {
  const w = settings.idleWidgets;
  const accent = settings.accentColor;
  const muted = isDark ? 'text-slate-400' : 'text-slate-600';
  const set = (patch: Partial<IdleWidgetSettings>) => onChange({ idleWidgets: { ...w, ...patch } });

  const toggle = (id: IdleWidgetId) => {
    const has = w.items.includes(id);
    if (has && w.items.length === 1) return; // keep at least one
    const items = has ? w.items.filter((x) => x !== id) : [...w.items, id];
    set({ items, pinned: w.pinned !== 'none' && !items.includes(w.pinned) ? 'none' : w.pinned });
  };

  return (
    <section aria-labelledby="section-idle-readouts" className={`rounded-2xl p-4 ${cardClass}`}>
      <SectionTitle id="section-idle-readouts" icon={<LayoutGrid className="h-3.5 w-3.5" />} title="Rotating Readouts" hint="Small readouts take turns in the resting island" accent={accent} muted={muted} />
      {renderSwitch({
        id: 'idle-widgets-enabled',
        label: 'Rotate readouts',
        description: 'Otherwise the island just shows the time',
        checked: w.enabled,
        onToggle: (v) => set({ enabled: v }),
      })}
      <div className={`mt-2 space-y-2 ${w.enabled ? '' : 'pointer-events-none opacity-40'}`}>
        <div className="flex flex-wrap gap-1.5">
          {IDLE_WIDGET_OPTIONS.map((opt) => {
            const order = w.items.indexOf(opt.id);
            return (
              <Chip key={opt.id} active={order >= 0} accent={accent} isDark={isDark} label={`Readout: ${opt.label}`} onClick={() => toggle(opt.id)}>
                {order >= 0 && (
                  <span className="flex h-4 w-4 items-center justify-center rounded-full text-[9px] font-bold text-slate-950" style={{ backgroundColor: accent }}>
                    {order + 1}
                  </span>
                )}
                {opt.label}
              </Chip>
            );
          })}
        </div>
        <div className="flex items-center justify-between gap-3 py-1">
          <span className="text-[12px] font-medium">Show first</span>
          <select
            aria-label="Readout shown first"
            value={w.pinned}
            onChange={(e) => set({ pinned: e.target.value as IdleWidgetSettings['pinned'] })}
            className={`rounded-lg px-2 py-1 text-[11px] font-semibold ${isDark ? 'bg-slate-900 text-slate-100' : 'bg-white text-slate-900'}`}
          >
            <option value="none">In order</option>
            {w.items.map((id) => (
              <option key={id} value={id}>
                {IDLE_WIDGET_OPTIONS.find((o) => o.id === id)?.label}
              </option>
            ))}
          </select>
        </div>
        <RangeRow id="idle-rotate" label="Switch every" value={w.rotateSec} min={3} max={30} format={(v) => `${v} s`} accent={accent} isDark={isDark} onChange={(v) => set({ rotateSec: v })} />
      </div>
    </section>
  );
}

/** Network, USB, privacy and chime moments. */
export function LiveInfoSection({ settings, isDark, cardClass, onChange, renderSwitch }: SectionsProps) {
  const li = settings.liveInfo;
  const accent = settings.accentColor;
  const muted = isDark ? 'text-slate-400' : 'text-slate-600';
  const set = (patch: Partial<LiveInfoSettings>) => onChange({ liveInfo: { ...li, ...patch } });
  // 0..2 MB/s on a gentle curve so small thresholds are easy to pick
  const steps = [0, 16, 32, 64, 128, 256, 512, 1024, 2048];
  const stepIndex = Math.max(0, steps.findIndex((s) => s >= li.netSpeedThresholdKBps));

  return (
    <section aria-labelledby="section-live-info" className={`rounded-2xl p-4 ${cardClass}`}>
      <SectionTitle id="section-live-info" icon={<Radar className="h-3.5 w-3.5" />} title="Live Info" hint="Moments the island picks up from Windows" accent={accent} muted={muted} />
      <div className="divide-y divide-white/[0.06]">
        {renderSwitch({
          id: 'live-privacy-marks',
          label: 'Mic & camera marks',
          description: 'Violet = microphone, teal = camera, while any app uses them',
          checked: li.privacyIndicators,
          onToggle: (v) => set({ privacyIndicators: v }),
        })}
        {renderSwitch({
          id: 'live-privacy-alerts',
          label: 'Announce mic & camera',
          description: 'A pop-up naming the app when one starts',
          checked: li.privacyAlerts,
          onToggle: (v) => set({ privacyAlerts: v }),
        })}
        {renderSwitch({
          id: 'live-usb',
          label: 'USB drives',
          description: 'Pop-up when a drive is plugged in or removed',
          checked: li.usbAlerts,
          onToggle: (v) => set({ usbAlerts: v }),
        })}
      </div>
      <RangeRow
        id="live-net-threshold"
        label="Net speed shows above"
        value={stepIndex}
        min={0}
        max={steps.length - 1}
        format={(i) => {
          const kb = steps[i] ?? 0;
          return kb === 0 ? 'Always' : kb >= 1024 ? `${kb / 1024} MB/s` : `${kb} KB/s`;
        }}
        accent={accent}
        isDark={isDark}
        onChange={(i) => set({ netSpeedThresholdKBps: steps[i] ?? 64 })}
      />
      <Segmented<HourlyChime>
        label="On the hour"
        value={li.hourlyChime}
        options={[
          { id: 'off', label: 'Off' },
          { id: 'glow', label: 'Glow' },
          { id: 'sweep', label: 'Sweep' },
        ]}
        accent={accent}
        isDark={isDark}
        onChange={(v) => set({ hourlyChime: v })}
      />
    </section>
  );
}

/** Apps pinned to the island's Apps tab. */
export function QuickLaunchSection({ settings, isDark, cardClass, onChange }: Omit<SectionsProps, 'renderSwitch'>) {
  const accent = settings.accentColor;
  const muted = isDark ? 'text-slate-400' : 'text-slate-600';
  const toggle = (id: QuickLaunchId) => {
    const has = settings.quickLaunch.includes(id);
    if (!has && settings.quickLaunch.length >= 8) return;
    onChange({ quickLaunch: has ? settings.quickLaunch.filter((x) => x !== id) : [...settings.quickLaunch, id] });
  };

  return (
    <section aria-labelledby="section-quick-launch" className={`rounded-2xl p-4 ${cardClass}`}>
      <SectionTitle id="section-quick-launch" icon={<Rocket className="h-3.5 w-3.5" />} title="Quick Launch" hint={`Pinned apps on the island's Apps tab · ${settings.quickLaunch.length}/8`} accent={accent} muted={muted} />
      <div className="flex flex-wrap gap-1.5">
        {QUICK_LAUNCH_OPTIONS.map((opt) => {
          const { icon: Icon, hue } = QUICK_LAUNCH_ICONS[opt.id];
          return (
            <Chip key={opt.id} active={settings.quickLaunch.includes(opt.id)} accent={accent} isDark={isDark} label={`Pin ${opt.label}`} onClick={() => toggle(opt.id)}>
              <Icon className="h-3.5 w-3.5" style={{ color: hue }} />
              {opt.label}
            </Chip>
          );
        })}
      </div>
    </section>
  );
}

/** Extra media gestures and looks. */
export function MediaExtrasSection({ settings, isDark, cardClass, onChange, renderSwitch }: SectionsProps) {
  const m = settings.mediaExtras;
  const accent = settings.accentColor;
  const muted = isDark ? 'text-slate-400' : 'text-slate-600';
  const set = (patch: Partial<MediaExtras>) => onChange({ mediaExtras: { ...m, ...patch } });

  return (
    <section aria-labelledby="section-media-extras" className={`rounded-2xl p-4 ${cardClass}`}>
      <SectionTitle id="section-media-extras" icon={<Music4 className="h-3.5 w-3.5" />} title="Media" hint="Gestures and looks while something plays" accent={accent} muted={muted} />
      <div className="divide-y divide-white/[0.06]">
        {renderSwitch({
          id: 'media-swipe',
          label: 'Swipe to skip',
          description: 'Two-finger swipe sideways (or Shift + wheel) over the island',
          checked: m.swipeToSkip,
          onToggle: (v) => set({ swipeToSkip: v }),
        })}
        {renderSwitch({
          id: 'media-peek-controls',
          label: 'Controls on hover',
          description: 'Previous, play/pause and next right in the peek',
          checked: m.peekControls,
          onToggle: (v) => set({ peekControls: v }),
        })}
        {renderSwitch({
          id: 'media-art-glow',
          label: 'Album-art tint',
          description: 'The glass picks up the cover’s colour',
          checked: m.artGlow,
          onToggle: (v) => set({ artGlow: v }),
        })}
      </div>
    </section>
  );
}

