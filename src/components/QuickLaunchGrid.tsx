import {
  Activity,
  Calculator,
  Camera,
  FolderOpen,
  Music2,
  NotebookPen,
  Palette,
  Settings2,
  SquareTerminal,
  type LucideIcon,
} from 'lucide-react';
import type { QuickLaunchId } from '../types/ipc';
import { QUICK_LAUNCH_OPTIONS } from '../utils/settings';

/** Each app gets its own icon and hue, tuned to sit on dark or light glass. */
export const QUICK_LAUNCH_ICONS: Record<QuickLaunchId, { icon: LucideIcon; hue: string }> = {
  explorer: { icon: FolderOpen, hue: '#FBBF24' },
  calculator: { icon: Calculator, hue: '#94A3B8' },
  notepad: { icon: NotebookPen, hue: '#60A5FA' },
  terminal: { icon: SquareTerminal, hue: '#A3E635' },
  settings: { icon: Settings2, hue: '#CBD5E1' },
  taskmgr: { icon: Activity, hue: '#F472B6' },
  paint: { icon: Palette, hue: '#FB923C' },
  camera: { icon: Camera, hue: '#2DD4BF' },
  spotify: { icon: Music2, hue: '#4ADE80' },
};

interface QuickLaunchGridProps {
  apps: QuickLaunchId[];
  isDark: boolean;
  onLaunch: (app: QuickLaunchId) => void;
}

export function QuickLaunchGrid({ apps, isDark, onLaunch }: QuickLaunchGridProps) {
  if (apps.length === 0) {
    return (
      <div className={`flex flex-1 items-center justify-center text-[11px] ${isDark ? 'text-slate-400' : 'text-slate-600'}`}>
        Pin apps in Settings → Quick Launch
      </div>
    );
  }

  return (
    <div className="mt-2.5 grid flex-1 grid-cols-4 content-center gap-2">
      {apps.map((id) => {
        const { icon: Icon, hue } = QUICK_LAUNCH_ICONS[id];
        const label = QUICK_LAUNCH_OPTIONS.find((o) => o.id === id)?.label ?? id;
        return (
          <button
            key={id}
            type="button"
            onClick={() => onLaunch(id)}
            aria-label={`Open ${label}`}
            className={`group flex flex-col items-center gap-1.5 rounded-2xl py-2.5 transition-colors ${
              isDark ? 'hover:bg-white/[0.08]' : 'hover:bg-slate-900/[0.06]'
            }`}
          >
            <span
              className="flex h-10 w-10 items-center justify-center rounded-[14px] transition-transform group-hover:scale-105 group-active:scale-95"
              style={{
                background: `linear-gradient(150deg, ${hue}38, ${hue}12)`,
                boxShadow: `inset 0 0 0 1px ${hue}45, inset 0 1px 0 rgba(255,255,255,0.18)`,
              }}
            >
              <Icon className="h-5 w-5" style={{ color: hue }} />
            </span>
            <span className={`max-w-full truncate px-1 text-[10px] font-semibold ${isDark ? 'text-slate-200' : 'text-slate-800'}`}>
              {label}
            </span>
          </button>
        );
      })}
    </div>
  );
}
