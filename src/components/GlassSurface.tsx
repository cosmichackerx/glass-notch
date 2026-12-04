import type { ReactNode } from 'react';
import { motion } from 'framer-motion';
import type { MotionSpeed, ResolvedThemeId } from '../types/ipc';
import { getMotionDurationSec, getMotionSpring, hexToRgb } from '../utils/formatters';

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
  isDragTarget?: boolean;
  isAlert?: boolean;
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
  isDragTarget = false,
  isAlert = false,
  className = '',
  children,
  onMouseEnter,
  onMouseLeave,
  onClick,
}: GlassSurfaceProps) {
  const palette = getThemePalette(themeId);
  const isDark = !palette.isLight;
  const blurPx = Math.round((blurIntensity / 100) * 34 + 6);
  const { r, g, b } = hexToRgb(accentColor);

  const baseAlpha = palette.isLight
    ? (isNativeHost ? 0.78 : 0.80) + (100 - blurIntensity) * 0.0014
    : (isNativeHost ? 0.72 : 0.76) + (100 - blurIntensity) * 0.0016;

  const backgroundGradient = `linear-gradient(180deg, ${palette.topRgba(baseAlpha)} 0%, ${palette.bottomRgba(baseAlpha)} 100%)`;

  const borderWidth = themeId === 'high-contrast' ? 2 : 1;
  const borderStroke = isDragTarget ? `rgba(${r}, ${g}, ${b}, 0.85)` : palette.border;

  const boxShadow = isDark
    ? `0 16px 38px rgba(0, 0, 0, 0.50), 0 2px 8px rgba(0, 0, 0, 0.30), inset 0 1px 0 rgba(255, 255, 255, 0.20), inset 0 0 0 ${borderWidth}px ${borderStroke}`
    : `0 16px 38px rgba(15, 23, 42, 0.16), 0 2px 8px rgba(15, 23, 42, 0.08), inset 0 1px 0 rgba(255, 255, 255, 0.92), inset 0 0 0 ${borderWidth}px ${borderStroke}`;

  const springTransition = reducedMotion
    ? { duration: 0.14, ease: 'easeOut' as const }
    : getMotionSpring(motionSpeed, isAlert);

  const glowAlpha = isDragTarget ? 0.24 : isAlert ? 0.16 : immersiveGlow ? 0.12 : 0;

  return (
    <motion.div
      data-testid="glass-notch-surface"
      onMouseEnter={onMouseEnter}
      onMouseLeave={onMouseLeave}
      onClick={onClick}
      animate={{
        width,
        height,
        borderRadius: radius,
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
      {themeId !== 'high-contrast' && (
        <svg
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 h-full w-full"
          style={{
            opacity: isDark ? 0.032 : 0.022,
            mixBlendMode: isDark ? 'overlay' : 'multiply',
          }}
        >
          <filter id="glass-notch-noise">
            <feTurbulence type="fractalNoise" baseFrequency="0.82" numOctaves="3" stitchTiles="stitch" />
          </filter>
          <rect width="100%" height="100%" filter="url(#glass-notch-noise)" />
        </svg>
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

      <div className="relative z-10 h-full w-full">{children}</div>
    </motion.div>
  );
}
