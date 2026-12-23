import { useEffect, useState } from 'react';

/**
 * The most characterful colour of an artwork: the average of its more saturated pixels (falls back to the
 * plain average for grey covers). Returns null until known, or when the image can't be read.
 */
export function useArtworkColor(dataUrl: string | null | undefined, enabled: boolean): string | null {
  const [color, setColor] = useState<string | null>(null);

  useEffect(() => {
    if (!enabled || !dataUrl) {
      setColor(null);
      return;
    }
    let cancelled = false;
    const img = new Image();
    img.onload = () => {
      if (cancelled) return;
      setColor(extractColor(img));
    };
    img.onerror = () => {
      if (!cancelled) setColor(null);
    };
    img.src = dataUrl;
    return () => {
      cancelled = true;
    };
  }, [dataUrl, enabled]);

  return color;
}

function extractColor(img: HTMLImageElement): string | null {
  try {
    const size = 24;
    const canvas = document.createElement('canvas');
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext('2d');
    if (!ctx) return null;
    ctx.drawImage(img, 0, 0, size, size);
    const { data } = ctx.getImageData(0, 0, size, size);

    let r = 0, g = 0, b = 0, n = 0;
    let ar = 0, ag = 0, ab = 0, an = 0;
    for (let i = 0; i < data.length; i += 4) {
      const pr = data[i] ?? 0, pg = data[i + 1] ?? 0, pb = data[i + 2] ?? 0;
      ar += pr; ag += pg; ab += pb; an++;
      const max = Math.max(pr, pg, pb), min = Math.min(pr, pg, pb);
      const sat = max === 0 ? 0 : (max - min) / max;
      if (sat > 0.35 && max > 60) {
        r += pr; g += pg; b += pb; n++;
      }
    }
    const pick = n > size * size * 0.06 ? [r / n, g / n, b / n] : an > 0 ? [ar / an, ag / an, ab / an] : null;
    if (!pick) return null;
    // Lift dark picks so the wash stays visible on dark glass
    const lift = Math.max(...pick) < 140 ? 140 / Math.max(1, Math.max(...pick)) : 1;
    return `#${pick.map((v) => Math.round(Math.min(255, v * lift)).toString(16).padStart(2, '0')).join('')}`;
  } catch {
    return null; // tainted canvas or no 2D context
  }
}
