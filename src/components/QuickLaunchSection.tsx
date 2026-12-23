import { Plus, RefreshCw, Rocket, Search, X } from 'lucide-react';
import { useEffect, useState } from 'react';
import { findApp, requestAppScan, useAppList } from '../utils/appList';
import { MAX_PINNED_APPS } from '../utils/settings';
import { AppIcon } from './QuickLaunchGrid';
import { SectionTitle, type SectionsProps } from './StudioSettingsSections';

/** Apps pinned to the island's Apps tab, picked from what is really installed on this PC. */
export function QuickLaunchSection({ settings, isDark, cardClass, onChange }: Omit<SectionsProps, 'renderSwitch'>) {
  const list = useAppList();
  const [query, setQuery] = useState('');
  const accent = settings.accentColor;
  const muted = isDark ? 'text-slate-400' : 'text-slate-600';
  const tile = isDark ? 'border-white/10 bg-white/[0.03]' : 'border-slate-900/10 bg-white/60';
  const pinned = settings.quickLaunch;
  const full = pinned.length >= MAX_PINNED_APPS;

  useEffect(() => {
    requestAppScan(false);
  }, []);

  const words = query.trim().toLowerCase().split(/\s+/);
  const available = (list.installed ?? []).filter((app) => !pinned.includes(app.id) && words.every((word) => app.name.toLowerCase().includes(word)));

  const status = list.failed
    ? 'The scan did not work. Try Rescan.'
    : list.installed
      ? `${list.installed.length} apps found on this PC`
      : 'Looking for your apps…';

  return (
    <section aria-labelledby="section-quick-launch" className={`rounded-2xl p-4 ${cardClass}`}>
      <SectionTitle id="section-quick-launch" icon={<Rocket className="h-3.5 w-3.5" />} title="Quick Launch" hint={`Pinned to the island's Apps tab · ${pinned.length}/${MAX_PINNED_APPS}`} accent={accent} muted={muted} />

      {pinned.length === 0 ? (
        <p className={`rounded-xl border border-dashed px-3 py-3 text-[11px] ${isDark ? 'border-white/10' : 'border-slate-900/10'} ${muted}`}>
          Nothing pinned yet. Add apps from the list below.
        </p>
      ) : (
        <ul aria-label="Pinned apps" className="flex flex-wrap gap-1.5">
          {pinned.map((id) => {
            const app = findApp(list, id);
            const name = app?.name ?? (list.installed ? 'Not installed' : 'Loading…');
            return (
              <li key={id} className="flex items-center gap-2 rounded-xl border py-1.5 pl-2 pr-1.5 text-[11px] font-semibold" style={{ borderColor: `${accent}88`, backgroundColor: `${accent}1C` }}>
                <AppIcon name={name} icon={app?.icon ?? ''} className="h-5 w-5" />
                <span className="max-w-[150px] truncate" title={app ? name : id}>
                  {name}
                </span>
                <button
                  type="button"
                  aria-label={`Remove ${name}`}
                  onClick={() => onChange({ quickLaunch: pinned.filter((x) => x !== id) })}
                  className={`rounded-md p-0.5 transition-colors ${isDark ? 'hover:bg-white/15' : 'hover:bg-slate-900/10'}`}
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              </li>
            );
          })}
        </ul>
      )}

      <div className="mt-4 flex flex-wrap items-center gap-2">
        <label className={`flex min-w-[180px] flex-1 items-center gap-2 rounded-xl border px-3 py-2 ${tile}`}>
          <Search className={`h-3.5 w-3.5 shrink-0 ${muted}`} />
          <input
            type="search"
            aria-label="Search installed apps"
            placeholder="Search installed apps"
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
            }}
            className="w-full bg-transparent text-[12px] outline-none"
          />
        </label>
        <button
          type="button"
          disabled={list.scanning}
          onClick={() => {
            requestAppScan(true);
          }}
          className="flex items-center gap-1.5 rounded-xl px-3 py-2 text-[11px] font-semibold disabled:opacity-60"
          style={{ backgroundColor: `${accent}22`, color: accent }}
        >
          <RefreshCw className={`h-3.5 w-3.5 ${list.scanning ? 'animate-spin' : ''}`} />
          {list.scanning ? 'Scanning…' : 'Rescan'}
        </button>
      </div>
      <p role="status" className={`mt-2 text-[11px] ${muted}`}>
        {status}
        {full ? ` · All ${MAX_PINNED_APPS} places are used. Remove one to add another.` : ''}
      </p>

      {list.installed && available.length === 0 && <p className={`mt-3 text-[11px] ${muted}`}>No app matches your search.</p>}
      <ul aria-label="Installed apps" className="glass-scroll mt-2 grid max-h-[420px] grid-cols-1 gap-1.5 overflow-y-auto pr-1 sm:grid-cols-2 lg:grid-cols-3">
        {available.map((app) => (
          <li key={app.id}>
            <button
              type="button"
              aria-label={`Add ${app.name}`}
              disabled={full}
              onClick={() => onChange({ quickLaunch: [...pinned, app.id] })}
              className={`group flex w-full items-center gap-2.5 rounded-xl border px-2.5 py-2 text-left text-[11.5px] font-medium transition-colors disabled:opacity-45 ${tile} ${
                isDark ? 'enabled:hover:bg-white/[0.09]' : 'enabled:hover:bg-white'
              }`}
            >
              <AppIcon name={app.name} icon={app.icon} className="h-6 w-6 shrink-0" />
              <span className="min-w-0 flex-1 truncate" title={app.name}>
                {app.name}
              </span>
              <Plus className="h-3.5 w-3.5 shrink-0 opacity-50 group-enabled:group-hover:opacity-100" style={{ color: accent }} />
            </button>
          </li>
        ))}
      </ul>
    </section>
  );
}
