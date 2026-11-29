import type { ReactNode } from 'react';
import { motion } from 'framer-motion';
import type { EffectiveTheme } from '../types/ipc';
import { hexToRgb } from '../utils/formatters';

interface GlassSurfaceProps {
  width: number;
  height: number;
  radius: number;
  theme: EffectiveTheme;
  blurIntensity: number;
  accentColor: string;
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

export function GlassSurface({
  width,
  height,
  radius,
  theme,
  blurIntensity,
  accentColor,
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
  const isDark = theme === 'dark';
  const blurPx = Math.round((blurIntensity / 100) * 34 + 4);
  const { r, g, b } = hexToRgb(accentColor);

  // In native WebView2, Win32 Acrylic blurs the real desktop behind the HWND.
  // Keep CSS opacity balanced so real wallpaper blur shows through while preserving >= 7:1 text contrast.
  const darkAlphaTop = isNativeHost ? 0.62 + (100 - blurIntensity) * 0.0022 : 0.74 + (100 - blurIntensity) * 0.0018;
  const darkAlphaBottom = isNativeHost ? 0.76 + (100 - blurIntensity) * 0.0018 : 0.86 + (100 - blurIntensity) * 0.0012;

  const lightAlphaTop = isNativeHost ? 0.72 + (100 - blurIntensity) * 0.0018 : 0.80 + (100 - blurIntensity) * 0.0014;
  const lightAlphaBottom = isNativeHost ? 0.84 + (100 - blurIntensity) * 0.0012 : 0.90 + (100 - blurIntensity) * 0.0008;

  const backgroundGradient = isDark
    ? `linear-gradient(180deg, rgba(16, 19, 27, ${darkAlphaTop.toFixed(3)}) 0%, rgba(10, 12, 18, ${darkAlphaBottom.toFixed(3)}) 100%)`
    : `linear-gradient(180deg, rgba(250, 251, 255, ${lightAlphaTop.toFixed(3)}) 0%, rgba(236, 241, 249, ${lightAlphaBottom.toFixed(3)}) 100%)`;

  const borderStroke = isDragTarget
    ? `rgba(${r}, ${g}, ${b}, 0.78)`
    : isDark
      ? 'rgba(255, 255, 255, 0.16)'
      : 'rgba(15, 23, 42, 0.12)';

  const boxShadow = isDark
    ? `0 16px 38px rgba(0, 0, 0, 0.48), 0 2px 8px rgba(0, 0, 0, 0.30), inset 0 1px 0 rgba(255, 255, 255, 0.22), inset 0 0 0 1px ${borderStroke}`
    : `0 16px 38px rgba(15, 23, 42, 0.16), 0 2px 8px rgba(15, 23, 42, 0.08), inset 0 1px 0 rgba(255, 255, 255, 0.92), inset 0 0 0 1px ${borderStroke}`;

  const springTransition = reducedMotion
    ? { duration: 0.12, ease: 'easeOut' as const }
    : isAlert
      ? { type: 'spring' as const, stiffness: 450, damping: 29, mass: 0.82 }
      : { type: 'spring' as const, stiffness: 390, damping: 31, mass: 0.88 };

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
        color: isDark ? '#F8FAFC' : '#0F172A',
      }}
      className={`relative overflow-hidden select-none ${className}`}
    >
      {/* Subtle Acrylic fractal micro-grain texture */}
      <svg
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 h-full w-full"
        style={{
          opacity: isDark ? 0.032 : 0.024,
          mixBlendMode: isDark ? 'overlay' : 'multiply',
        }}
      >
        <filter id="glass-notch-noise">
          <feTurbulence type="fractalNoise" baseFrequency="0.82" numOctaves="3" stitchTiles="stitch" />
        </filter>
        <rect width="100%" height="100%" filter="url(#glass-notch-noise)" />
      </svg>

      {/* Top specular lens highlight */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-4 top-0 h-[1px]"
        style={{
          background: isDark
            ? 'linear-gradient(90deg, transparent 0%, rgba(255,255,255,0.42) 50%, transparent 100%)'
            : 'linear-gradient(90deg, transparent 0%, rgba(255,255,255,0.95) 50%, transparent 100%)',
        }}
      />

      {/* Ambient accent radial halo when drag-active or alert */}
      {(isDragTarget || isAlert) && (
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0"
          style={{
            background: `radial-gradient(circle at 50% 0%, rgba(${r}, ${g}, ${b}, ${isDragTarget ? '0.24' : '0.14'}) 0%, transparent 70%)`,
          }}
        />
      )}

      <div className="relative z-10 h-full w-full">{children}</div>
    </motion.div>
  );
}
