import { findApp, useAppList } from '../utils/appList';

/** An app's own icon, or its first letter when it has none. */
export function AppIcon({ name, icon, className }: { name: string; icon: string; className: string }) {
  return icon ? (
    <img src={icon} alt="" draggable={false} className={`${className} object-contain`} />
  ) : (
    <span aria-hidden="true" className={`${className} flex items-center justify-center rounded-lg bg-slate-500/25 text-[13px] font-bold`}>
      {name.charAt(0).toUpperCase()}
    </span>
  );
}

interface QuickLaunchGridProps {
  apps: string[];
  isDark: boolean;
  onLaunch: (app: string) => void;
}

export function QuickLaunchGrid({ apps, isDark, onLaunch }: QuickLaunchGridProps) {
  const list = useAppList();
  const found = apps.map((id) => findApp(list, id)).filter((app) => app !== undefined);

  if (found.length === 0) {
    return (
      <div className={`flex flex-1 items-center justify-center text-[11px] ${isDark ? 'text-slate-400' : 'text-slate-600'}`}>
        Pin apps in Settings → Apps
      </div>
    );
  }

  return (
    <div className="mt-2.5 grid flex-1 grid-cols-4 content-center gap-2">
      {found.map((app) => (
        <button
          key={app.id}
          type="button"
          onClick={() => onLaunch(app.id)}
          aria-label={`Open ${app.name}`}
          title={app.name}
          className={`group flex min-w-0 flex-col items-center gap-1.5 rounded-2xl py-2.5 transition-colors ${
            isDark ? 'hover:bg-white/[0.08]' : 'hover:bg-slate-900/[0.06]'
          }`}
        >
          <span
            className={`flex h-10 w-10 items-center justify-center rounded-[14px] transition-transform group-hover:scale-105 group-active:scale-95 ${
              isDark ? 'bg-white/[0.07]' : 'bg-slate-900/[0.05]'
            }`}
          >
            <AppIcon name={app.name} icon={app.icon} className="h-7 w-7" />
          </span>
          <span className={`max-w-full truncate px-1 text-[10px] font-semibold ${isDark ? 'text-slate-200' : 'text-slate-800'}`}>
            {app.name}
          </span>
        </button>
      ))}
    </div>
  );
}
