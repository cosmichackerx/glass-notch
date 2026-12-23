import type { DynamicColorSettings } from '../types/ipc';

interface ChangeScheduleSelectProps {
  label: string;
  value: DynamicColorSettings;
  isDark: boolean;
  onChange: (next: DynamicColorSettings) => void;
}

/** "When does it change": on a timer, with each song, or on the beat. Shared by accent and rim light. */
export function ChangeScheduleSelect({ label, value, isDark, onChange }: ChangeScheduleSelectProps) {
  return (
    <select
      aria-label={label}
      value={value.mode === 'timed' ? String(value.intervalSec) : value.mode}
      onChange={(e) => {
        const v = e.target.value;
        onChange(v === 'song' || v === 'beat' ? { ...value, mode: v } : { ...value, mode: 'timed', intervalSec: Number(v) });
      }}
      className={`rounded-lg px-2 py-1 text-[11px] font-semibold ${isDark ? 'bg-slate-900 text-slate-100' : 'bg-white text-slate-900'}`}
    >
      <optgroup label="On a timer">
        <option value="15">Every 15 seconds</option>
        <option value="30">Every 30 seconds</option>
        <option value="60">Every minute</option>
        <option value="300">Every 5 minutes</option>
        <option value="900">Every 15 minutes</option>
        <option value="3600">Every hour</option>
      </optgroup>
      <optgroup label="With the music">
        <option value="song">Each new song</option>
        <option value="beat">On the beat</option>
      </optgroup>
    </select>
  );
}

export function describeSchedule(value: DynamicColorSettings, what: string): string {
  if (value.mode === 'beat') return `${what} shifts on the kick drum while music plays`;
  if (value.mode === 'song') return `${what} changes with each new song`;
  return `${what} moves on to the next on a timer`;
}
