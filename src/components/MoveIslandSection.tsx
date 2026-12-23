import { animate, motion, useMotionValue, useTransform } from "framer-motion";
import { Move, RotateCcw } from "lucide-react";
import { useEffect, useRef } from "react";
import type { HostCommand } from "../types/ipc";

interface MoveIslandSectionProps {
  accentColor: string;
  isDark: boolean;
  cardClass: string;
  mutedText: string;
  onCommand?: (command: HostCommand) => void;
  onResetPosition?: () => void;
}

const BASE = 200; // joystick diameter
const KNOB = 64;
const REACH = (BASE - KNOB) / 2; // how far the knob can travel from the centre
const TOP_SPEED = 1100; // logical px per second at full tilt

/** Nine spots the island can glide to: fractions across and down the screen. */
const SPOTS: { label: string; fx: number; fy: number }[] = [
  { label: "Top left", fx: 0, fy: 0 },
  { label: "Top centre", fx: 0.5, fy: 0 },
  { label: "Top right", fx: 1, fy: 0 },
  { label: "Middle left", fx: 0, fy: 0.5 },
  { label: "Centre", fx: 0.5, fy: 0.5 },
  { label: "Middle right", fx: 1, fy: 0.5 },
  { label: "Bottom left", fx: 0, fy: 1 },
  { label: "Bottom centre", fx: 0.5, fy: 1 },
  { label: "Bottom right", fx: 1, fy: 1 },
];

/**
 * A joystick that flies the island around the screen: tilt further for more speed (speed grows with the square
 * of the tilt, so small moves stay precise), and the knob springs back to the centre when let go.
 */
export function MoveIslandSection({
  accentColor,
  isDark,
  cardClass,
  mutedText,
  onCommand,
  onResetPosition,
}: MoveIslandSectionProps) {
  const x = useMotionValue(0);
  const y = useMotionValue(0);
  const glow = useTransform([x, y], ([vx, vy]: number[]) =>
    Math.min(1, Math.hypot(vx ?? 0, vy ?? 0) / REACH),
  );
  const ringShadow = useTransform(
    glow,
    (g) =>
      `0 0 ${18 + g * 30}px ${accentColor}${Math.round(40 + g * 120)
        .toString(16)
        .padStart(2, "0")}`,
  );
  const baseRef = useRef<HTMLDivElement>(null);
  const activeRef = useRef(false);
  const carryRef = useRef({ x: 0, y: 0 });
  const rafRef = useRef(0);
  const disabled = !onCommand;

  const send = (dx: number, dy: number, done: boolean) =>
    onCommand?.({ type: "island:nudge", dx, dy, done });

  // While the stick is tilted, move the island every frame by velocity × time; whole pixels only, carrying the rest
  const loop = (last: number) => (now: number) => {
    if (!activeRef.current) return;
    const dt = Math.min(0.05, (now - last) / 1000);
    const nx = x.get() / REACH;
    const ny = y.get() / REACH;
    const mag = Math.min(1, Math.hypot(nx, ny));
    if (mag > 0.06) {
      const speed = TOP_SPEED * mag * mag;
      carryRef.current.x += (nx / mag) * speed * dt;
      carryRef.current.y += (ny / mag) * speed * dt;
      const sx = Math.trunc(carryRef.current.x);
      const sy = Math.trunc(carryRef.current.y);
      if (sx || sy) {
        carryRef.current.x -= sx;
        carryRef.current.y -= sy;
        send(sx, sy, false);
      }
    }
    rafRef.current = requestAnimationFrame(loop(now));
  };

  const setKnob = (clientX: number, clientY: number) => {
    const rect = baseRef.current?.getBoundingClientRect();
    if (!rect) return;
    let dx = clientX - (rect.left + rect.width / 2);
    let dy = clientY - (rect.top + rect.height / 2);
    const d = Math.hypot(dx, dy);
    if (d > REACH) {
      dx = (dx / d) * REACH;
      dy = (dy / d) * REACH;
    }
    x.set(dx);
    y.set(dy);
  };

  const release = () => {
    if (!activeRef.current) return;
    activeRef.current = false;
    cancelAnimationFrame(rafRef.current);
    carryRef.current = { x: 0, y: 0 };
    send(0, 0, true);
    animate(x, 0, { type: "spring", stiffness: 520, damping: 18 });
    animate(y, 0, { type: "spring", stiffness: 520, damping: 18 });
  };

  useEffect(() => () => cancelAnimationFrame(rafRef.current), []);

  const onKey = (e: React.KeyboardEvent) => {
    const step = e.shiftKey ? 24 : 4;
    const moves: Record<string, [number, number]> = {
      ArrowLeft: [-step, 0],
      ArrowRight: [step, 0],
      ArrowUp: [0, -step],
      ArrowDown: [0, step],
    };
    const m = moves[e.key];
    if (!m || disabled) return;
    e.preventDefault();
    send(m[0], m[1], true);
  };

  const line = isDark ? "rgba(255,255,255,0.08)" : "rgba(15,23,42,0.1)";

  return (
    <section
      aria-labelledby="section-move"
      className={`rounded-2xl p-5 ${cardClass}`}
    >
      <div className="flex items-center gap-2">
        <span
          className="flex h-8 w-8 items-center justify-center rounded-lg"
          style={{ backgroundColor: accentColor + "22", color: accentColor }}
        >
          <Move className="h-4 w-4" />
        </span>
        <div>
          <h2 id="section-move" className="text-[15px] font-semibold">
            Move island
          </h2>
          <p className={`text-[11.5px] ${mutedText}`}>
            Tilt the stick to fly the island anywhere. Tilt further to go
            faster.
          </p>
        </div>
      </div>

      <div className="mt-6 flex flex-wrap items-start justify-center gap-12">
        <div className="flex flex-col items-center gap-3">
          <div
            ref={baseRef}
            role="slider"
            aria-label="Island joystick"
            aria-valuetext="Drag or use the arrow keys to move the island"
            tabIndex={disabled ? -1 : 0}
            onKeyDown={onKey}
            onPointerDown={(e) => {
              if (disabled) return;
              e.currentTarget.setPointerCapture(e.pointerId);
              activeRef.current = true;
              setKnob(e.clientX, e.clientY);
              rafRef.current = requestAnimationFrame(loop(performance.now()));
            }}
            onPointerMove={(e) =>
              activeRef.current && setKnob(e.clientX, e.clientY)
            }
            onPointerUp={release}
            onPointerCancel={release}
            onLostPointerCapture={release}
            className={`relative touch-none select-none rounded-full outline-none focus-visible:ring-2 ${disabled ? "opacity-40" : "cursor-grab active:cursor-grabbing"}`}
            style={{
              width: BASE,
              height: BASE,
              background: isDark
                ? `radial-gradient(circle at 50% 45%, rgba(255,255,255,0.07), rgba(255,255,255,0.02) 62%, rgba(0,0,0,0.25))`
                : `radial-gradient(circle at 50% 45%, #ffffff, #eef2f7 62%, #dde3ec)`,
              border: `1px solid ${line}`,
            }}
          >
            {/* Cross-hair and rings */}
            <div
              className="pointer-events-none absolute inset-[28%] rounded-full"
              style={{ border: `1px dashed ${line}` }}
            />
            <div
              className="pointer-events-none absolute left-1/2 top-3 bottom-3 w-px -translate-x-1/2"
              style={{ background: line }}
            />
            <div
              className="pointer-events-none absolute top-1/2 left-3 right-3 h-px -translate-y-1/2"
              style={{ background: line }}
            />
            <motion.div
              className="pointer-events-none absolute rounded-full"
              style={{
                width: KNOB,
                height: KNOB,
                left: (BASE - KNOB) / 2,
                top: (BASE - KNOB) / 2,
                x,
                y,
                background: `radial-gradient(circle at 35% 30%, #ffffff55, ${accentColor} 55%, ${accentColor}cc)`,
                boxShadow: ringShadow,
              }}
            />
          </div>
          <span className={`text-[11px] ${mutedText}`}>
            Arrow keys nudge it · Shift for bigger steps
          </span>
        </div>

        <div className="flex flex-col items-center gap-3">
          <span className="text-[12px] font-semibold">Jump to a spot</span>
          <div
            className="grid grid-cols-3 gap-2 rounded-2xl p-2"
            style={{
              border: `1px solid ${line}`,
              aspectRatio: "16 / 10",
              width: 220,
            }}
          >
            {SPOTS.map((s) => (
              <button
                key={s.label}
                type="button"
                aria-label={`Move island: ${s.label}`}
                title={s.label}
                disabled={disabled}
                onClick={() =>
                  onCommand?.({ type: "island:moveTo", fx: s.fx, fy: s.fy })
                }
                className={`group flex items-center justify-center rounded-lg transition-colors disabled:opacity-40 ${isDark ? "hover:bg-white/[0.07]" : "hover:bg-slate-900/[0.05]"}`}
              >
                <span
                  className="h-2 w-6 rounded-full transition-transform group-hover:scale-110"
                  style={{ backgroundColor: accentColor }}
                />
              </button>
            ))}
          </div>
          <button
            type="button"
            onClick={onResetPosition}
            disabled={!onResetPosition}
            className={`flex items-center gap-1.5 rounded-full px-3 py-1.5 text-[11.5px] font-semibold disabled:opacity-40 ${isDark ? "bg-white/[0.07] hover:bg-white/[0.12]" : "bg-slate-900/[0.06] hover:bg-slate-900/[0.1]"}`}
          >
            <RotateCcw className="h-3.5 w-3.5" />
            Back to top centre
          </button>
        </div>
      </div>

      {disabled && (
        <p className={`mt-4 text-center text-[11px] ${mutedText}`}>
          Moving the island works in the desktop app.
        </p>
      )}
    </section>
  );
}
