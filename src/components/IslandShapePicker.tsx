import { Check } from 'lucide-react';
import type { IslandShape } from '../types/ipc';
import { ISLAND_SHAPE_OPTIONS } from '../utils/settings';

interface IslandShapePickerProps {
  value: IslandShape;
  accentColor: string;
  isDark: boolean;
  onChange: (shape: IslandShape) => void;
}

const BODY = '#0B0F17';

/**
 * Silhouette art for each shape on a 120×44 canvas whose top edge is the display edge.
 * Docked shapes are drawn as one path so their fillets flare smoothly into the edge.
 */
function ShapeGlyph({ shape, accent }: { shape: IslandShape; accent: string }) {
  const rim = { stroke: `${accent}8C`, strokeWidth: 1 };
  switch (shape) {
    case 'capsule':
      return <rect x="30" y="11" width="60" height="15" rx="7.5" fill={BODY} {...rim} />;
    case 'micro':
      return <rect x="43" y="12" width="34" height="11" rx="5.5" fill={BODY} {...rim} />;
    case 'orb':
      return (
        <>
          <circle cx="60" cy="18" r="8" fill={BODY} />
          <circle cx="60" cy="18" r="4.6" fill="none" stroke={accent} strokeWidth="1.8" />
        </>
      );
    case 'flush':
      // Body 40..80 wide, 17 tall, 8px bottom corners, 5px concave fillets at the edge
      return (
        <path
          d="M35 0 H85 Q80 0 80 5 V9 Q80 17 72 17 H48 Q40 17 40 9 V5 Q40 0 35 0 Z"
          fill={BODY}
          {...rim}
        />
      );
    case 'tab':
      return (
        <path d="M48 0 H72 Q68.5 0 68.5 3.5 V7 Q68.5 15 60 15 Q51.5 15 51.5 7 V3.5 Q51.5 0 48 0 Z" fill={BODY} {...rim} />
      );
    case 'ledge':
      return <path d="M14 0 H106 V8 Q106 13 101 13 H19 Q14 13 14 8 Z" fill={BODY} {...rim} />;
  }
}

export function IslandShapePicker({ value, accentColor, isDark, onChange }: IslandShapePickerProps) {
  const mutedText = isDark ? 'text-slate-400' : 'text-slate-600';

  return (
    <div role="radiogroup" aria-label="Island shape" className="grid grid-cols-2 gap-2 sm:grid-cols-3">
      {ISLAND_SHAPE_OPTIONS.map((opt) => {
        const active = value === opt.id;
        return (
          <button
            key={opt.id}
            type="button"
            role="radio"
            aria-checked={active}
            aria-label={`Shape: ${opt.label}`}
            onClick={() => onChange(opt.id)}
            className={`group relative flex flex-col overflow-hidden rounded-xl border text-left transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-400 ${
              active
                ? isDark
                  ? 'bg-white/[0.08]'
                  : 'bg-white shadow-sm'
                : isDark
                  ? 'border-white/[0.08] bg-white/[0.03] hover:bg-white/[0.06]'
                  : 'border-slate-900/[0.08] bg-white/50 hover:bg-white'
            }`}
            style={active ? { borderColor: accentColor } : undefined}
          >
            {/* Preview: a sliver of a dark display with its top edge, lit by the current accent */}
            <div
              className="relative h-[62px] w-full"
              style={{
                background: `radial-gradient(120% 90% at 50% 0%, ${accentColor}2E 0%, transparent 62%), linear-gradient(180deg, #161B26 0%, #0E121A 100%)`,
              }}
            >
              <div className="absolute inset-x-0 top-0 h-px" style={{ background: `${accentColor}66` }} />
              <svg viewBox="0 0 120 44" className="absolute inset-0 h-full w-full" aria-hidden="true">
                <ShapeGlyph shape={opt.id} accent={accentColor} />
              </svg>
              {active && (
                <span
                  className="absolute right-1.5 top-1.5 flex h-4 w-4 items-center justify-center rounded-full"
                  style={{ backgroundColor: accentColor }}
                >
                  <Check className="h-2.5 w-2.5 text-slate-950" strokeWidth={3} />
                </span>
              )}
            </div>
            <div className="px-2.5 py-2">
              <div className="truncate text-[11px] font-semibold">{opt.label}</div>
              <div className={`truncate text-[9px] ${mutedText}`}>{opt.description}</div>
            </div>
          </button>
        );
      })}
    </div>
  );
}
