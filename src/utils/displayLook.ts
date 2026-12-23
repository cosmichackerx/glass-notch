import { useEffect, useState } from 'react';
import type { DisplayProfile, DisplayTuningSettings, SystemTelemetry } from '../types/ipc';
import { hexToRgb } from './formatters';

/** How the glass is drawn for the screen it is on. */
export interface DisplayLook {
  /** OLED: glass is true black, so those pixels are switched off. */
  trueBlack: boolean;
  /** Narrow-colour LCD: lift colour, edges and grain so they survive the panel. */
  vivid: boolean;
  /** Wide-colour screen: draw the rim light with Display P3 colours. */
  wideColor: boolean;
  /** OLED: shift the content now and then, and dim the resting island. */
  burnInGuard: boolean;
  /** Laptop on battery: animate the rim in coarse steps. */
  saveBattery: boolean;
}

export const STANDARD_LOOK: DisplayLook = { trueBlack: false, vivid: false, wideColor: false, burnInGuard: false, saveBattery: false };

export function resolvePanel(tuning: DisplayTuningSettings, display: DisplayProfile | undefined): DisplayProfile['panel'] {
  return tuning.panel === 'auto' ? (display?.panel ?? 'unknown') : tuning.panel;
}

export function resolveDisplayLook(tuning: DisplayTuningSettings, telemetry: SystemTelemetry): DisplayLook {
  if (!tuning.auto) return STANDARD_LOOK;
  const display = telemetry.display;
  const oled = resolvePanel(tuning, display) === 'oled';
  return {
    trueBlack: oled,
    vivid: !oled && display?.gamut === 'narrow',
    wideColor: display?.gamut === 'wide',
    burnInGuard: oled && tuning.burnInGuard,
    saveBattery: tuning.saveBattery && telemetry.hasBattery && !telemetry.isCharging,
  };
}

/** `#RRGGBB` or `#RRGGBBAA` as the same channel values in Display P3, which a wide screen shows more vividly. */
export function toDisplayP3(hex: string): string {
  const { r, g, b } = hexToRgb(hex.slice(0, 7));
  const alpha = hex.length === 9 ? parseInt(hex.slice(7), 16) / 255 : 1;
  const c = (v: number) => (v / 255).toFixed(4);
  return `color(display-p3 ${c(r)} ${c(g)} ${c(b)} / ${alpha.toFixed(3)})`;
}

const PANEL_LABEL = { oled: 'OLED', lcd: 'LCD', unknown: 'Unknown panel' } as const;
const GAMUT_LABEL = { narrow: 'limited colour', srgb: 'standard colour', wide: 'wide colour' } as const;
const FORM_LABEL = { laptop: 'Laptop', tablet: 'Tablet', desktop: 'Desktop PC' } as const;

/** One line for Settings, such as `Laptop · 15.5" built-in LCD · 60 Hz · 270 nits · limited colour`. */
export function describeDisplay(display: DisplayProfile | undefined): string {
  if (!display) return 'Screen details appear in the desktop app';
  const size = display.sizeInches > 0 ? `${display.sizeInches}" ` : '';
  const panel = PANEL_LABEL[display.panel] + (display.panel === 'oled' && display.panelSource === 'estimated' ? ' (likely)' : '');
  return [
    FORM_LABEL[display.formFactor],
    `${size}${display.isInternal ? 'built-in' : 'external'} ${panel}`,
    `${display.refreshHz} Hz`,
    display.maxNits > 0 ? `${display.maxNits} nits` : null,
    GAMUT_LABEL[display.gamut],
  ]
    .filter(Boolean)
    .join(' · ');
}

/** What the tuning does on this screen, in plain words. */
export function describeLook(look: DisplayLook): string {
  const parts = [
    look.trueBlack ? 'true-black glass' : null,
    look.vivid ? 'stronger colour and edges' : null,
    look.wideColor ? 'wide-colour rim light' : null,
    look.burnInGuard ? 'burn-in protection' : null,
    look.saveBattery ? 'fewer frames on battery' : 'smooth 60 fps visualizer',
  ].filter(Boolean);
  const text = parts.join(', ');
  return text.charAt(0).toUpperCase() + text.slice(1);
}

const SHIFT_PATH = [
  [0, 0],
  [1, 0],
  [1, 1],
  [0, 1],
  [-1, 1],
  [-1, 0],
  [-1, -1],
  [0, -1],
  [1, -1],
] as const;
export const SHIFT_EVERY_MS = 60_000;
export const DIM_AFTER_MS = 90_000;

/** OLED care: a one-pixel content offset that moves every minute, and `dim` once the island has rested a while. */
export function useBurnInGuard(enabled: boolean, resting: boolean): { x: number; y: number; dim: boolean } {
  const [step, setStep] = useState(0);
  const [dim, setDim] = useState(false);

  useEffect(() => {
    if (!enabled) return;
    const id = window.setInterval(() => setStep((s) => (s + 1) % SHIFT_PATH.length), SHIFT_EVERY_MS);
    return () => window.clearInterval(id);
  }, [enabled]);

  useEffect(() => {
    if (!enabled || !resting) return;
    const id = window.setTimeout(() => setDim(true), DIM_AFTER_MS);
    return () => {
      window.clearTimeout(id);
      setDim(false);
    };
  }, [enabled, resting]);

  const [x, y] = SHIFT_PATH[step] ?? SHIFT_PATH[0];
  return enabled ? { x, y, dim } : { x: 0, y: 0, dim: false };
}
