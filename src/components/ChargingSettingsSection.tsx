import { BatteryCharging, Check, Play } from 'lucide-react';
import type { ChargingSettings, NotchSettings, SystemTelemetry } from '../types/ipc';
import { CHARGING_SCENE_OPTIONS } from '../utils/settings';
import { ChargingScene } from './ChargingScene';

interface ChargingSettingsSectionProps {
  settings: NotchSettings;
  telemetry: SystemTelemetry;
  isDark: boolean;
  cardClass: string;
  onChange: (charging: ChargingSettings) => void;
  /** Ask the host to show the card in the island now. */
  onPreview?: () => void;
  renderSwitch: (props: {
    id: string;
    label: string;
    description: string;
    checked: boolean;
    onToggle: (checked: boolean) => void;
  }) => React.ReactNode;
}

export function ChargingSettingsSection({
  settings,
  telemetry,
  isDark,
  cardClass,
  onChange,
  onPreview,
  renderSwitch,
}: ChargingSettingsSectionProps) {
  const charging = settings.charging;
  const accent = settings.accentColor;
  const muted = isDark ? 'text-slate-400' : 'text-slate-600';
  const set = (patch: Partial<ChargingSettings>) => onChange({ ...charging, ...patch });
  // Thumbnails show your real level when there's a battery, so you see exactly what you'll get
  const samplePercent = telemetry.hasBattery ? Math.max(12, telemetry.batteryPercent) : 64;

  return (
    <section aria-labelledby="section-charging" className={`rounded-2xl p-4 ${cardClass}`}>
      <div className="mb-3 flex items-center justify-between gap-3">
        <div>
          <h2 id="section-charging" className="flex items-center gap-2 text-[13px] font-semibold">
            <BatteryCharging className="h-4 w-4" style={{ color: accent }} />
            Charging
          </h2>
          <p className={`text-[11px] ${muted}`}>The card the island opens into when you plug in</p>
        </div>
        {onPreview && (
          <button
            type="button"
            onClick={onPreview}
            className={`flex items-center gap-1.5 rounded-full px-3 py-1.5 text-[11px] font-semibold transition-colors ${
              isDark ? 'bg-white/10 hover:bg-white/15' : 'bg-slate-900/[0.08] hover:bg-slate-900/12'
            }`}
          >
            <Play className="h-3 w-3" fill="currentColor" />
            Preview in island
          </button>
        )}
      </div>

      <div role="radiogroup" aria-label="Charging scene" className="grid grid-cols-2 gap-2 sm:grid-cols-3">
        {CHARGING_SCENE_OPTIONS.map((opt) => {
          const active = charging.scene === opt.id;
          return (
            <button
              key={opt.id}
              type="button"
              role="radio"
              aria-checked={active}
              aria-label={`Scene: ${opt.label}`}
              onClick={() => set({ scene: opt.id })}
              className={`relative rounded-xl border p-2.5 text-left transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-400 ${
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
              {/* Same dark glass as the island, so the thumbnail matches what appears on screen */}
              <div className="rounded-lg p-2" style={{ background: 'linear-gradient(180deg, #121722, #0B0F17)' }}>
                <ChargingScene
                  scene={opt.id}
                  percent={samplePercent}
                  accent={accent}
                  animate={!settings.reducedMotion}
                  height={18}
                />
              </div>
              <div className="mt-2 flex items-center justify-between gap-1">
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

      <div className="mt-3 grid grid-cols-1 gap-x-6 divide-y divide-white/[0.06] sm:grid-cols-2 sm:divide-y-0">
        {renderSwitch({
          id: 'charging-card',
          label: 'Charging card on plug-in',
          description: 'Open the card when the charger connects',
          checked: charging.card,
          onToggle: (v) => set({ card: v }),
        })}
        {renderSwitch({
          id: 'charging-eta',
          label: 'Time until full',
          description: 'Clock time it will be full, plus minutes left',
          checked: charging.timeToFull,
          onToggle: (v) => set({ timeToFull: v }),
        })}
        {renderSwitch({
          id: 'charging-full',
          label: 'Full charge notice',
          description: 'A short pop-up when it reaches 100%',
          checked: charging.fullAlert,
          onToggle: (v) => set({ fullAlert: v }),
        })}
        {renderSwitch({
          id: 'charging-details',
          label: 'Watts & battery health',
          description: 'Charge rate and capacity left vs. new',
          checked: charging.details,
          onToggle: (v) => set({ details: v }),
        })}
        {renderSwitch({
          id: 'charging-rotate',
          label: 'New scene every plug-in',
          description: 'Each time the charger connects, the card uses the next scene',
          checked: charging.rotateScene,
          onToggle: (v) => set({ rotateScene: v }),
        })}
      </div>
    </section>
  );
}
