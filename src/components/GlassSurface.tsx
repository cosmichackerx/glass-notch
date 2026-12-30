import { useEffect, useRef, type ReactNode } from 'react';
import { motion, useAnimationControls } from 'framer-motion';
import type { ExpandFeel, HourlyChime, MotionSpeed, ResolvedThemeId, RimLight } from '../types/ipc';
import { getExpandSpring, getMotionDurationSec, hexToRgb } from '../utils/formatters';
import { RIM_LIGHT_OPTIONS } from '../utils/settings';
import { STANDARD_LOOK, toDisplayP3, useBurnInGuard, type DisplayLook } from '../utils/displayLook';

/** The rim's conic gradient: a preset palette, or a travelling highlight in the accent colour. */
export function rimGradient(rim: RimLight, accentColor: string, wideColor = false): string | null {
  if (rim === 'none') return null;
  const preset = RIM_LIGHT_OPTIONS.find((o) => o.id === rim);
  const stops =
    preset && preset.stops.length > 0
      ? preset.stops
      : [`${accentColor}10`, `${accentColor}F0`, `${accentColor}30`, `${accentColor}10`, `${accentColor}90`, `${accentColor}10`];
  return `conic-gradient(${(wideColor ? stops.map(toDisplayP3) : stops).join(', ')})`;
}

/** Fine grain as a small picture: drawn once and repeated, instead of being computed again with every redraw. */
const GRAIN = `url("data:image/svg+xml,${encodeURIComponent(
  '<svg xmlns="http://www.w3.org/2000/svg" width="160" height="160"><filter id="n"><feTurbulence type="fractalNoise" baseFrequency="0.82" numOctaves="3" stitchTiles="stitch"/></filter><rect width="160" height="160" filter="url(#n)"/></svg>'
)}")`;

interface GlassSurfaceProps {
  width: number;
  height: number;
  radius: number;
  themeId: ResolvedThemeId;
  blurIntensity: number;
  accentColor: string;
  motionSpeed: MotionSpeed;
  immersiveGlow: boolean;
  reducedMotion: boolean;
  isNativeHost: boolean;
  isAlert?: boolean;
  /** Flat on the anchored edge (top, or bottom when `dockBottom`), rounded on the free side. */
  docked?: boolean;
  /** Concave fillets joining a docked surface to the screen edge (logical px). */
  earRadius?: number;
  dockBottom?: boolean;
  /** Light along the inner edge. */
  rim?: RimLight;
  rimMotion?: boolean;
  rimWidth?: number;
  /** How solid the glass is (60..100). */
  glassOpacity?: number;
  /** Album-art colour washed into the glass, or null. */
  tintColor?: string | null;
  expandFeel?: ExpandFeel;
  /** Hourly chime style; the chime plays whenever `chimeKey` changes. */
  chime?: HourlyChime;
  chimeKey?: number;
  /** The content gives a small sideways nudge whenever this changes. */
  nudgeKey?: string | null;
  /** Tuning for the screen the island is on. */
  look?: DisplayLook;
  /** Nothing is going on: the island may dim itself to protect an OLED panel. */
  resting?: boolean;
  className?: string;
  children: ReactNode;
  onMouseEnter?: () => void;
  onMouseLeave?: () => void;
  onClick?: () => void;
}

interface ThemePalette {
  topRgba: (alpha: number) => string;
  bottomRgba: (alpha: number) => string;
  isLight: boolean;
  border: string;
  topRim: string;
  foreground: string;
  haloTint: string | null;
}

function getThemePalette(themeId: ResolvedThemeId): ThemePalette {
  switch (themeId) {
    case 'light':
      return {
        isLight: true,
        topRgba: (a) => `rgba(250, 251, 255, ${a.toFixed(3)})`,
        bottomRgba: (a) => `rgba(235, 240, 249, ${(a + 0.08).toFixed(3)})`,
        border: 'rgba(15, 23, 42, 0.14)',
        topRim: 'rgba(255, 255, 255, 0.96)',
        foreground: '#0F172A',
        haloTint: null,
      };
    case 'aurora':
      return {
        isLight: false,
        topRgba: (a) => `rgba(22, 24, 52, ${a.toFixed(3)})`,
        bottomRgba: (a) => `rgba(11, 14, 30, ${(a + 0.12).toFixed(3)})`,
        border: 'rgba(167, 139, 250, 0.28)',
        topRim: 'rgba(125, 211, 252, 0.52)',
        foreground: '#F8FAFC',
        haloTint: 'rgba(139, 92, 246, 0.20)',
      };
    case 'emerald-mist':
      return {
        isLight: false,
        topRgba: (a) => `rgba(12, 32, 29, ${a.toFixed(3)})`,
        bottomRgba: (a) => `rgba(7, 18, 17, ${(a + 0.12).toFixed(3)})`,
        border: 'rgba(52, 211, 153, 0.26)',
        topRim: 'rgba(110, 231, 183, 0.48)',
        foreground: '#F8FAFC',
        haloTint: 'rgba(16, 185, 129, 0.18)',
      };
    case 'crimson-velvet':
      return {
        isLight: false,
        topRgba: (a) => `rgba(36, 17, 30, ${a.toFixed(3)})`,
        bottomRgba: (a) => `rgba(19, 9, 17, ${(a + 0.12).toFixed(3)})`,
        border: 'rgba(251, 113, 133, 0.28)',
        topRim: 'rgba(253, 164, 175, 0.48)',
        foreground: '#FFF1F2',
        haloTint: 'rgba(244, 63, 94, 0.18)',
      };
    case 'high-contrast':
      return {
        isLight: false,
        topRgba: () => 'rgba(5, 6, 10, 0.96)',
        bottomRgba: () => 'rgba(2, 3, 5, 0.98)',
        border: 'rgba(255, 255, 255, 0.65)',
        topRim: 'rgba(255, 255, 255, 0.92)',
        foreground: '#FFFFFF',
        haloTint: null,
      };
    case 'dark':
    default:
      return {
        isLight: false,
        topRgba: (a) => `rgba(16, 19, 27, ${a.toFixed(3)})`,
        bottomRgba: (a) => `rgba(10, 12, 18, ${(a + 0.12).toFixed(3)})`,
        border: 'rgba(255, 255, 255, 0.16)',
        topRim: 'rgba(255, 255, 255, 0.42)',
        foreground: '#F8FAFC',
        haloTint: null,
      };
  }
}

export function GlassSurface({
  width,
  height,
  radius,
  themeId,
  blurIntensity,
  accentColor,
  motionSpeed,
  immersiveGlow,
  reducedMotion,
  isNativeHost,
  isAlert = false,
  docked = false,
  earRadius = 0,
  dockBottom = false,
  rim = 'none',
  rimMotion = false,
  rimWidth = 1,
  glassOpacity = 88,
  tintColor = null,
  expandFeel = 'spring',
  chime = 'off',
  chimeKey = 0,
  nudgeKey = null,
  look = STANDARD_LOOK,
  resting = false,
  className = '',
  children,
  onMouseEnter,
  onMouseLeave,
  onClick,
}: GlassSurfaceProps) {
  const themePalette = getThemePalette(themeId);
  const isDark = !themePalette.isLight;
  // OLED: black pixels are switched off, so dark glass becomes true black; coloured themes keep their halo
  const palette =
    look.trueBlack && isDark
      ? { ...themePalette, topRgba: () => 'rgb(0, 0, 0)', bottomRgba: () => 'rgb(0, 0, 0)' }
      : themePalette;
  const guard = useBurnInGuard(look.burnInGuard, resting);
  const blurPx = Math.round((blurIntensity / 100) * 34 + 6);
  const { r, g, b } = hexToRgb(accentColor);

  // Glass opacity sets the body; less blur nudges it a little more solid
  const baseAlpha = Math.min(0.96, (glassOpacity / 100) * (palette.isLight ? 0.94 : 0.92) + (100 - blurIntensity) * 0.0008);

  // A small sideways nudge of the content (not the glass, which is cut to its exact shape) on new alerts
  const nudge = useAnimationControls();
  const lastNudge = useRef(nudgeKey);
  useEffect(() => {
    if (!nudgeKey || nudgeKey === lastNudge.current) return;
    lastNudge.current = nudgeKey;
    if (reducedMotion) return;
    void nudge.start({ x: [0, -4, 4, -2.5, 2, 0], transition: { duration: 0.42, ease: 'easeOut' } });
  }, [nudgeKey, reducedMotion, nudge]);

  const rimBackground = rimGradient(rim, accentColor, look.wideColor);
  const tint = tintColor ? hexToRgb(tintColor) : null;

  const backgroundGradient = `linear-gradient(180deg, ${palette.topRgba(baseAlpha)} 0%, ${palette.bottomRgba(baseAlpha)} 100%)`;

  const borderWidth = themeId === 'high-contrast' ? 2 : 1;
  // A limited-colour LCD washes thin light lines out, so they are drawn a little stronger there
  const borderStroke = look.vivid && themeId === 'dark' ? 'rgba(255, 255, 255, 0.24)' : palette.border;

  const boxShadow = isDark
    ? `0 16px 38px rgba(0, 0, 0, 0.50), 0 2px 8px rgba(0, 0, 0, 0.30), inset 0 1px 0 rgba(255, 255, 255, 0.20), inset 0 0 0 ${borderWidth}px ${borderStroke}`
    : `0 16px 38px rgba(15, 23, 42, 0.16), 0 2px 8px rgba(15, 23, 42, 0.08), inset 0 1px 0 rgba(255, 255, 255, 0.92), inset 0 0 0 ${borderWidth}px ${borderStroke}`;

  const springTransition = reducedMotion
    ? { duration: 0.14, ease: 'easeOut' as const }
    : getExpandSpring(motionSpeed, expandFeel, isAlert);

  const glowAlpha = isAlert ? 0.16 : immersiveGlow ? 0.12 : 0;

  // Docked shapes are square on the screen-edge side so they read as part of the display edge
  const edgeRadius = docked ? 0 : radius;
  const corners = {
    borderTopLeftRadius: dockBottom ? radius : edgeRadius,
    borderTopRightRadius: dockBottom ? radius : edgeRadius,
    borderBottomLeftRadius: dockBottom ? edgeRadius : radius,
    borderBottomRightRadius: dockBottom ? edgeRadius : radius,
  };
  const ear = docked ? earRadius : 0;
  // Ears continue the edge-side tint of the gradient so the seam is invisible
  const earColor = dockBottom ? palette.bottomRgba(baseAlpha) : palette.topRgba(baseAlpha);

  const surface = (
    <motion.div
      data-testid="glass-notch-surface"
      onMouseEnter={onMouseEnter}
      onMouseLeave={onMouseLeave}
      onClick={onClick}
      initial={{
        width,
        height,
        ...corners,
      }}
      animate={{
        width,
        height,
        ...corners,
      }}
      transition={springTransition}
      style={{
        background: backgroundGradient,
        backdropFilter: isNativeHost ? undefined : `blur(${blurPx}px) saturate(180%)`,
        WebkitBackdropFilter: isNativeHost ? undefined : `blur(${blurPx}px) saturate(180%)`,
        boxShadow,
        color: palette.foreground,
      }}
      className={`relative overflow-hidden select-none ${className}`}
    >
      {/* Subtle Acrylic fractal micro-grain texture */}
      {themeId !== 'high-contrast' && !(look.trueBlack && isDark) && (
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0"
          style={{
            backgroundImage: GRAIN,
            // More grain on limited-colour panels: it hides the banding they show in dark gradients
            opacity: isDark ? (look.vivid ? 0.05 : 0.032) : 0.022,
            mixBlendMode: isDark ? 'overlay' : 'multiply',
          }}
        />
      )}

      {/* Top specular lens highlight */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-4 top-0 h-[1px]"
        style={{
          background: `linear-gradient(90deg, transparent 0%, ${palette.topRim} 50%, transparent 100%)`,
        }}
      />

      {/* Ambient theme / accent radial halo */}
      {(glowAlpha > 0 || palette.haloTint) && (
        <motion.div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0"
          animate={{ opacity: 1 }}
          transition={{ duration: getMotionDurationSec(motionSpeed) }}
          style={{
            background: palette.haloTint
              ? `radial-gradient(circle at 22% 0%, ${palette.haloTint} 0%, transparent 65%), radial-gradient(circle at 80% 0%, rgba(${r}, ${g}, ${b}, ${glowAlpha}) 0%, transparent 65%)`
              : `radial-gradient(circle at 50% 0%, rgba(${r}, ${g}, ${b}, ${glowAlpha}) 0%, transparent 72%)`,
          }}
        />
      )}

      {/* Album-art colour washing in from the artwork's side */}
      {tint && (
        <div
          aria-hidden="true"
          data-testid="glass-art-glow"
          className="pointer-events-none absolute inset-0 transition-opacity duration-700"
          style={{
            background: `radial-gradient(120% 140% at 8% 50%, rgba(${tint.r}, ${tint.g}, ${tint.b}, 0.34) 0%, rgba(${tint.r}, ${tint.g}, ${tint.b}, 0.08) 55%, transparent 80%)`,
          }}
        />
      )}

      {/* Hourly chime: a soft accent wash, or a bright band sweeping across */}
      {chime !== 'off' && chimeKey > 0 && !reducedMotion && (
        <motion.div
          key={`chime-${chimeKey}`}
          aria-hidden="true"
          data-testid="glass-chime"
          className="pointer-events-none absolute inset-0"
          initial={chime === 'glow' ? { opacity: 0 } : { x: '-110%' }}
          animate={chime === 'glow' ? { opacity: [0, 1, 0] } : { x: '110%' }}
          transition={{ duration: chime === 'glow' ? 1.8 : 1.3, ease: 'easeInOut' }}
          style={{
            background:
              chime === 'glow'
                ? `radial-gradient(circle at 50% 50%, rgba(${r}, ${g}, ${b}, 0.42) 0%, transparent 75%)`
                : `linear-gradient(100deg, transparent 20%, rgba(255,255,255,0.0) 30%, rgba(${r}, ${g}, ${b}, 0.55) 50%, rgba(255,255,255,0.0) 70%, transparent 80%)`,
          }}
        />
      )}

      {/* Rim light: a gradient ring just inside the edge, optionally circulating */}
      {rimBackground && (
        <div
          aria-hidden="true"
          data-testid="glass-rim"
          className="gn-rim pointer-events-none absolute inset-0"
          style={{
            borderRadius: 'inherit',
            padding: rimWidth,
            opacity: guard.dim ? 0.4 : rim === 'accent' || look.vivid ? 0.95 : 0.8,
            filter: look.vivid ? 'saturate(1.3) brightness(1.1)' : undefined,
            transition: 'opacity 1.2s ease',
          }}
        >
          <div
            className={`gn-rim-disc ${rimMotion && !reducedMotion ? 'gn-rim-spin' : ''} ${look.saveBattery ? 'gn-rim-eco' : ''}`}
            style={{ background: rimBackground }}
          />
        </div>
      )}

      <div
        className="relative z-10 h-full w-full"
        style={
          look.burnInGuard
            ? { transform: `translate(${guard.x}px, ${guard.y}px)`, opacity: guard.dim ? 0.6 : 1, transition: 'opacity 1.2s ease, transform 2s ease' }
            : undefined
        }
      >
        <motion.div animate={nudge} className="h-full w-full">
          {children}
        </motion.div>
      </div>
    </motion.div>
  );

  if (ear <= 0) return surface;

  // Each ear is an ear×ear square beside the surface on the edge side, minus a circle centred on its
  // outer free-side corner: a concave fillet that flares the surface into the screen edge.
  const earStyle = (side: 'left' | 'right') => {
    const cx = side === 'left' ? '0' : '100%';
    const cy = dockBottom ? '0' : '100%';
    // The drawn curve sits ~1.5px inside the native region's circle: the region clips the excess, while a
    // region larger than the drawing would leave a bright sliver of desktop along the curve.
    const mask = `radial-gradient(circle at ${cx} ${cy}, transparent ${Math.max(0, ear - 2)}px, #000 ${Math.max(0.5, ear - 1.5)}px)`;
    return {
      position: 'absolute' as const,
      width: ear,
      height: ear,
      [side]: -ear,
      [dockBottom ? 'bottom' : 'top']: 0,
      background: earColor,
      WebkitMaskImage: mask,
      maskImage: mask,
      pointerEvents: 'none' as const,
    };
  };

  return (
    <div className="relative" style={{ marginLeft: ear, marginRight: ear }}>
      <div aria-hidden="true" data-testid="glass-notch-ear" style={earStyle('left')} />
      {surface}
      <div aria-hidden="true" data-testid="glass-notch-ear" style={earStyle('right')} />
    </div>
  );
}
