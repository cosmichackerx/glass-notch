import { MonitorCog } from 'lucide-react';
import type { DisplayTuningSettings, SystemTelemetry } from '../types/ipc';
import { describeDisplay, describeLook, resolveDisplayLook, resolvePanel } from '../utils/displayLook';
import { SectionTitle, Segmented, type SectionsProps } from './StudioSettingsSections';

/** Automatic tuning for the screen (OLED, LCD, wide colour) and the PC (battery or plugged in). */
export function DisplayTuningSection({ settings, telemetry, isDark, cardClass, onChange, renderSwitch }: SectionsProps & { telemetry: SystemTelemetry }) {
  const t = settings.displayTuning;
  const muted = isDark ? 'text-slate-400' : 'text-slate-600';
  const set = (patch: Partial<DisplayTuningSettings>) => onChange({ displayTuning: { ...t, ...patch } });
  const oled = resolvePanel(t, telemetry.display) === 'oled';

  return (
    <section aria-labelledby="section-display-tuning" className={`rounded-2xl p-4 ${cardClass}`}>
      <SectionTitle id="section-display-tuning" icon={<MonitorCog className="h-3.5 w-3.5" />} title="Display Tuning" hint={describeDisplay(telemetry.display)} accent={settings.accentColor} muted={muted} />

      {renderSwitch({
        id: 'display-auto',
        label: 'Tune for this screen',
        description: t.auto ? describeLook(resolveDisplayLook(t, telemetry)) : 'Off: the same look on every screen',
        checked: t.auto,
        onToggle: (auto) => set({ auto }),
      })}

      {t.auto && (
        <>
          <Segmented
            label="Panel type"
            value={t.panel}
            options={[
              { id: 'auto', label: 'Detect' },
              { id: 'oled', label: 'OLED' },
              { id: 'lcd', label: 'LCD' },
            ]}
            accent={settings.accentColor}
            isDark={isDark}
            onChange={(panel) => set({ panel })}
          />
          {oled &&
            renderSwitch({
              id: 'display-burn-in',
              label: 'Burn-in protection',
              description: 'Shifts the content by one pixel each minute and dims the resting island',
              checked: t.burnInGuard,
              onToggle: (burnInGuard) => set({ burnInGuard }),
            })}
          {telemetry.hasBattery &&
            renderSwitch({
              id: 'display-save-battery',
              label: 'Save battery',
              description: 'Fewer animation frames while unplugged',
              checked: t.saveBattery,
              onToggle: (saveBattery) => set({ saveBattery }),
            })}
        </>
      )}
    </section>
  );
}
