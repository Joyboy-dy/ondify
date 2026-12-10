const BUCKETS = 12;

const clamp = (value: number, low: number, high: number) => Math.min(high, Math.max(low, value));

/** Hue, saturation and lightness, each from 0 to 1. */
export function toHsl(r: number, g: number, b: number): [number, number, number] {
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const l = (max + min) / 2;
  const d = max - min;
  if (d === 0) return [0, 0, l];
  const s = d / (1 - Math.abs(2 * l - 1));
  const h = max === r ? ((g - b) / d + 6) % 6 : max === g ? (b - r) / d + 2 : (r - g) / d + 4;
  return [h / 6, s, l];
}

function toHex(h: number, s: number, l: number): string {
  const a = s * Math.min(l, 1 - l);
  const channel = (n: number) => {
    const k = (n + h * 12) % 12;
    const value = l - a * Math.max(-1, Math.min(k - 3, 9 - k, 1));
    return Math.round(value * 255)
      .toString(16)
      .padStart(2, "0");
  };
  return `#${channel(0)}${channel(8)}${channel(4)}`;
}

/**
 * The colour a picture leaves in the eye, from a small sample of its pixels (RGBA bytes): the
 * most present hue among its coloured pixels, kept dark enough for light text on top. A picture
 * with hardly any colour gives its grey; one with nothing visible gives null.
 */
export function dominantTone(pixels: ArrayLike<number>): string | null {
  const buckets = Array.from({ length: BUCKETS }, () => ({ r: 0, g: 0, b: 0, weight: 0 }));
  let seen = 0;
  let coloured = 0;
  let lightness = 0;
  for (let i = 0; i + 3 < pixels.length; i += 4) {
    if ((pixels[i + 3] ?? 0) < 128) continue;
    const r = (pixels[i] ?? 0) / 255;
    const g = (pixels[i + 1] ?? 0) / 255;
    const b = (pixels[i + 2] ?? 0) / 255;
    const [h, s, l] = toHsl(r, g, b);
    seen += 1;
    lightness += l;
    if (s < 0.08 || l < 0.08 || l > 0.92) continue;
    const bucket = buckets[Math.floor(h * BUCKETS) % BUCKETS];
    if (!bucket) continue;
    coloured += 1;
    bucket.r += r * s;
    bucket.g += g * s;
    bucket.b += b * s;
    bucket.weight += s;
  }
  if (seen === 0) return null;
  // A few coloured pixels in a grey picture are a detail, not its colour.
  if (coloured < seen * 0.08) return toHex(0, 0, clamp(lightness / seen, 0.2, 0.34));
  const best = buckets.reduce((a, b) => (b.weight > a.weight ? b : a));
  const [h, s, l] = toHsl(best.r / best.weight, best.g / best.weight, best.b / best.weight);
  // A muted picture still tints the page a little more than it shows.
  return toHex(h, Math.min(s * 1.4, 0.6), clamp(l, 0.26, 0.4));
}
