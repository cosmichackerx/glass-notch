import { useEffect, useRef, useState } from 'react';
import type { MediaState, NotchSettings, RimLight } from '../types/ipc';
import { useArtworkColor } from './artColor';
import { hexToRgb } from './formatters';

/** Our own rotation of hues the accent drifts through. */
export const DYNAMIC_PALETTE = ['#38BDF8', '#A78BFA', '#F472B6', '#FB923C', '#FACC15', '#4ADE80', '#2DD4BF', '#818CF8'] as const;

export const BEAT_EVENT = 'glassnotch:beat';

const TRANSITION_MS = 900;
const BEAT_TRANSITION_MS = 260;
/** Every step of a fade repaints the whole island, so it takes few of them. */
const FADE_STEP_MS = 60;

function mix(from: string, to: string, t: number): string {
  const a = hexToRgb(from);
  const b = hexToRgb(to);
  const ch = (x: number, y: number) => Math.round(x + (y - x) * t).toString(16).padStart(2, '0');
  return `#${ch(a.r, b.r)}${ch(a.g, b.g)}${ch(a.b, b.b)}`.toUpperCase();
}

/**
 * The accent to paint with right now. With dynamic colour off it is simply the chosen accent; on, it
 * steps through the palette on a timer, with each new song (taking the cover's colour when there is one),
 * or on detected beats, easing between colours.
 */
export function useDynamicAccent(settings: NotchSettings, media: MediaState): string {
  const { enabled, mode, intervalSec } = settings.dynamicColor;
  const base = settings.accentColor;
  const artColor = useArtworkColor(media.artworkDataUrl, enabled && mode === 'song');
  const [shown, setShown] = useState(base);
  const shownRef = useRef(base);
  shownRef.current = shown;
  const indexRef = useRef(Math.max(0, DYNAMIC_PALETTE.findIndex((c) => c === base.toUpperCase())));
  const rafRef = useRef(0);

  const fadeTo = (target: string, duration: number) => {
    cancelAnimationFrame(rafRef.current);
    const from = shownRef.current;
    if (settings.reducedMotion || duration <= 0 || typeof requestAnimationFrame !== 'function') {
      setShown(target);
      return;
    }
    const start = performance.now();
    let last = start;
    const step = (now: number) => {
      const t = Math.min(1, (now - start) / duration);
      if (t >= 1 || now - last >= FADE_STEP_MS) {
        last = now;
        setShown(mix(from, target, 1 - Math.pow(1 - t, 3)));
      }
      if (t < 1) rafRef.current = requestAnimationFrame(step);
    };
    rafRef.current = requestAnimationFrame(step);
  };
  const fadeRef = useRef(fadeTo);
  fadeRef.current = fadeTo;

  const next = (duration: number) => {
    indexRef.current = (indexRef.current + 1) % DYNAMIC_PALETTE.length;
    fadeRef.current(DYNAMIC_PALETTE[indexRef.current] ?? base, duration);
  };
  const nextRef = useRef(next);
  nextRef.current = next;

  // Off: follow the chosen accent
  useEffect(() => {
    if (!enabled) {
      cancelAnimationFrame(rafRef.current);
      setShown(base);
    }
  }, [enabled, base]);

  // Timer
  useEffect(() => {
    if (!enabled || mode !== 'timed') return;
    const id = window.setInterval(() => nextRef.current(TRANSITION_MS), intervalSec * 1000);
    return () => window.clearInterval(id);
  }, [enabled, mode, intervalSec]);

  // Each new song: the cover's colour, or the next palette colour
  const trackKey = media.hasMedia ? `${media.title}|${media.artist}` : '';
  useEffect(() => {
    if (!enabled || mode !== 'song' || !trackKey) return;
    if (artColor) fadeRef.current(artColor.toUpperCase(), TRANSITION_MS);
    else nextRef.current(TRANSITION_MS);
  }, [enabled, mode, trackKey, artColor]);

  // Beats from the host (only while music plays)
  const playing = media.hasMedia && media.isPlaying;
  useEffect(() => {
    if (!enabled || mode !== 'beat' || !playing) return;
    const onBeat = () => nextRef.current(BEAT_TRANSITION_MS);
    window.addEventListener(BEAT_EVENT, onBeat);
    return () => window.removeEventListener(BEAT_EVENT, onBeat);
  }, [enabled, mode, playing]);

  useEffect(() => () => cancelAnimationFrame(rafRef.current), []);

  return enabled ? shown : base;
}

/** Rim presets the cycling rim light steps through. */
export const RIM_CYCLE: readonly RimLight[] = ['prism', 'lagoon', 'ember', 'glacier', 'accent'];

/**
 * The rim light to show now. With cycling off it is the chosen rim; on, it steps to the next preset on a
 * timer, with each new song, or on detected beats (while music plays).
 */
export function useRimCycle(settings: NotchSettings, media: MediaState): RimLight {
  const { enabled, mode, intervalSec } = settings.glass.rimCycle;
  const chosen = settings.glass.rim;
  const [index, setIndex] = useState(() => Math.max(0, RIM_CYCLE.indexOf(chosen)));
  const step = () => setIndex((i) => (i + 1) % RIM_CYCLE.length);

  useEffect(() => {
    if (!enabled || mode !== 'timed') return;
    const id = window.setInterval(step, intervalSec * 1000);
    return () => window.clearInterval(id);
  }, [enabled, mode, intervalSec]);

  const trackKey = media.hasMedia ? `${media.title}|${media.artist}` : '';
  const firstTrack = useRef(true);
  useEffect(() => {
    if (!enabled || mode !== 'song' || !trackKey) return;
    if (firstTrack.current) {
      firstTrack.current = false;
      return;
    }
    step();
  }, [enabled, mode, trackKey]);

  const playing = media.hasMedia && media.isPlaying;
  useEffect(() => {
    if (!enabled || mode !== 'beat' || !playing) return;
    window.addEventListener(BEAT_EVENT, step);
    return () => window.removeEventListener(BEAT_EVENT, step);
  }, [enabled, mode, playing]);

  return enabled ? (RIM_CYCLE[index] ?? chosen) : chosen;
}
