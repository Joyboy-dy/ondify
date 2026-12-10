import { toHsl } from "@/lib/ambient-tone";

type Rgb = [number, number, number];
/** Three colours as linear RGB (0 to 1), ready to be added as light. */
export type Palette = [Rgb, Rgb, Rgb];

const HUES = 12;
/** The second and third colours glow a little lighter: depth, then highlights. */
const LIGHTNESS = [0.58, 0.66, 0.74];

function hslToLinear(h: number, s: number, l: number): Rgb {
  const a = s * Math.min(l, 1 - l);
  const channel = (n: number) => {
    const k = (n + h * 12) % 12;
    return Math.pow(l - a * Math.max(-1, Math.min(k - 3, 9 - k, 1)), 2.2);
  };
  return [channel(0), channel(8), channel(4)];
}

/** Sable, a cool stone and Lin: a picture with no colour of its own gets the brand's. */
const QUIET: [number, number][] = [
  [0.09, 0.45],
  [0.55, 0.12],
  [0.1, 0.25],
];

/**
 * The picture's three most present hues (RGBA bytes), lifted to glow on a dark scene: the
 * colours a cover leaves in the eye. One hue alone gets two neighbours of itself; a picture
 * without colour gets the brand's.
 */
export function paletteFrom(pixels: ArrayLike<number>): Palette {
  const buckets = Array.from({ length: HUES }, () => ({ hue: 0, colour: 0, count: 0 }));
  for (let i = 0; i + 3 < pixels.length; i += 4) {
    if ((pixels[i + 3] ?? 0) < 128) continue;
    const [h, s, l] = toHsl(
      (pixels[i] ?? 0) / 255,
      (pixels[i + 1] ?? 0) / 255,
      (pixels[i + 2] ?? 0) / 255,
    );
    if (s < 0.15 || l < 0.1 || l > 0.92) continue;
    const bucket = buckets[Math.floor(h * HUES) % HUES];
    if (!bucket) continue;
    bucket.hue += h * s;
    bucket.colour += s;
    bucket.count += 1;
  }
  const found: [number, number][] = buckets
    .filter((bucket) => bucket.count > 0)
    .sort((a, b) => b.colour - a.colour)
    .slice(0, 3)
    .map((bucket) => [bucket.hue / bucket.colour, bucket.colour / bucket.count]);

  const first = found[0];
  const tones = !first
    ? QUIET
    : [0, 1, 2].map((n): [number, number] => {
        const shift = n === 1 ? 0.06 : -0.06;
        return found[n] ?? [(first[0] + shift + 1) % 1, first[1]];
      });
  return tones.map(([h, s], n) =>
    hslToLinear(h, Math.min(0.8, Math.max(0.12, s)), LIGHTNESS[n] ?? 0.62),
  ) as Palette;
}
