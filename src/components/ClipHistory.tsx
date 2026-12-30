import { AlignJustify, Clipboard, Copy, LayoutGrid, List, Trash2, X, type LucideIcon } from 'lucide-react';
import type { ClipboardItem, ClipStyle } from '../types/ipc';

const CLIP_STYLES: readonly { id: ClipStyle; label: string; icon: LucideIcon }[] = [
  { id: 'list', label: 'List', icon: List },
  { id: 'cards', label: 'Cards', icon: LayoutGrid },
  { id: 'compact', label: 'Compact', icon: AlignJustify },
];

function timeAgo(copiedAt: number, now: Date): string {
  const min = Math.floor((now.getTime() - copiedAt) / 60_000);
  if (min < 1) return 'now';
  if (min < 60) return `${min}m`;
  return min < 1440 ? `${Math.floor(min / 60)}h` : `${Math.floor(min / 1440)}d`;
}

interface ClipHistoryProps {
  items: ClipboardItem[];
  style: ClipStyle;
  now: Date;
  accentColor: string;
  isDark: boolean;
  largeText: boolean;
  onStyleChange: (style: ClipStyle) => void;
  onCopy: (item: ClipboardItem) => void;
  onDelete: (id: string) => void;
  onClear: () => void;
}

export function ClipHistory({ items, style, now, accentColor, isDark, largeText, onStyleChange, onCopy, onDelete, onClear }: ClipHistoryProps) {
  const surfaceCard = isDark ? 'bg-white/[0.06] border border-white/[0.08]' : 'bg-slate-900/[0.045] border border-slate-900/[0.08]';
  const subtleBtn = isDark ? 'hover:bg-white/12 text-slate-200' : 'hover:bg-slate-900/10 text-slate-800';
  const mutedText = isDark ? 'text-slate-300/75' : 'text-slate-600';
  const itemSurface = isDark ? 'bg-white/[0.05] hover:bg-white/[0.09]' : 'bg-white/60 hover:bg-white/90';

  const deleteButton = (item: ClipboardItem) => (
    <button
      type="button"
      onClick={() => onDelete(item.id)}
      aria-label={`Delete snippet ${item.preview}`}
      className={`shrink-0 rounded-full p-1 hover:text-rose-400 ${subtleBtn}`}
    >
      <X className="h-3 w-3" />
    </button>
  );

  return (
    // min-h-0 on every level lets the list shrink to the panel and scroll instead of growing past it
    <div className={`mt-2.5 flex min-h-0 flex-1 flex-col rounded-2xl p-2.5 ${surfaceCard}`}>
      {items.length === 0 ? (
        <div className="flex flex-1 flex-col items-center justify-center gap-1.5 text-center">
          <Clipboard className="h-6 w-6 opacity-75" style={{ color: accentColor }} />
          <div className="text-[12px] font-semibold">Clipboard History Empty</div>
          <div className={`text-[11px] ${mutedText}`}>Copy text anywhere in Windows and it appears here for 1-click reuse</div>
        </div>
      ) : (
        <>
          <div
            data-testid="clip-items"
            data-style={style}
            className={`glass-scroll min-h-0 flex-1 overflow-y-auto overscroll-contain pr-1 ${
              style === 'cards' ? 'grid auto-rows-max grid-cols-2 content-start gap-1.5' : `flex flex-col ${style === 'list' ? 'gap-1.5' : ''}`
            }`}
          >
            {items.map((item) =>
              style === 'cards' ? (
                <div key={item.id} className={`relative h-[70px] rounded-xl ${itemSurface}`}>
                  <button
                    type="button"
                    onClick={() => onCopy(item)}
                    title="Click to copy back to clipboard"
                    className="flex h-full w-full flex-col justify-between px-2.5 py-2 text-left"
                  >
                    <span className="line-clamp-2 break-words pr-4 text-[11px] font-medium leading-snug">{item.text.trim().slice(0, 240)}</span>
                    <span className={`text-[9px] font-medium ${mutedText}`}>{timeAgo(item.copiedAt, now)}</span>
                  </button>
                  <span className="absolute right-1 top-1">{deleteButton(item)}</span>
                </div>
              ) : (
                <div
                  key={item.id}
                  className={`flex shrink-0 items-center justify-between gap-2 ${
                    style === 'list'
                      ? `rounded-xl px-2.5 py-1.5 ${itemSurface}`
                      : `rounded-md px-1.5 ${isDark ? 'hover:bg-white/[0.09]' : 'hover:bg-white/90'}`
                  }`}
                >
                  <button
                    type="button"
                    onClick={() => onCopy(item)}
                    className="flex min-w-0 flex-1 items-center gap-2 text-left"
                    title="Click to copy back to clipboard"
                  >
                    {style === 'list' && <Copy className="h-3.5 w-3.5 shrink-0 opacity-65" style={{ color: accentColor }} />}
                    <span className={`truncate font-medium ${style === 'compact' ? 'text-[11px]' : largeText ? 'text-[13px]' : 'text-[12px]'}`}>
                      {item.preview}
                    </span>
                  </button>
                  {style === 'compact' && (
                    <span className={`tabular-nums shrink-0 text-[9px] font-medium ${mutedText}`}>{timeAgo(item.copiedAt, now)}</span>
                  )}
                  {deleteButton(item)}
                </div>
              )
            )}
          </div>

          <div className="mt-1.5 flex shrink-0 items-center justify-between pt-1">
            <div role="radiogroup" aria-label="Clip style" className={`flex rounded-full p-0.5 ${isDark ? 'bg-white/[0.07]' : 'bg-slate-900/[0.06]'}`}>
              {CLIP_STYLES.map(({ id, label, icon: Icon }) => (
                <button
                  key={id}
                  type="button"
                  role="radio"
                  aria-checked={style === id}
                  aria-label={label}
                  title={label}
                  onClick={() => onStyleChange(id)}
                  className={`flex h-6 w-7 items-center justify-center rounded-full transition-colors ${
                    style === id ? (isDark ? 'bg-white/16 text-white' : 'bg-white text-slate-900 shadow-sm') : mutedText
                  }`}
                >
                  <Icon className="h-3 w-3" />
                </button>
              ))}
            </div>
            <button
              type="button"
              onClick={onClear}
              className={`flex items-center gap-1 rounded-full px-2.5 py-1 text-[11px] font-semibold hover:text-rose-400 ${subtleBtn}`}
            >
              <Trash2 className="h-3 w-3" />
              Clear History
            </button>
          </div>
        </>
      )}
    </div>
  );
}
