// DiceBear's Waves style, CC0 1.0. Faces come from the API (`/api/faces/:id`).
// The lite core skips schema checks: the definitions and options are ours, never a visitor's.
import { Avatar, Style } from "@dicebear/core/lite";
import waves from "@dicebear/styles/waves.json";
import { BRAND_TONES } from "@ondify/shared";

/** Waves draws lighter bands of the tone it picks, so each cover keeps a single colour. */
const TONES = [...BRAND_TONES];

const coverStyle = new Style(waves);

/** A cover for what has none (a track, an artist): the same seed always draws the same waves. */
export const coverArt = (seed: string) =>
  new Avatar(coverStyle, { seed, backgroundColor: TONES }).toDataUri();

/** One of the brand tones, always the same for a seed: a category tile's colour. */
export function toneFor(seed: string): string {
  let hash = 0;
  for (const char of seed) hash = (hash * 31 + char.charCodeAt(0)) >>> 0;
  return TONES[hash % TONES.length] ?? "#24434e";
}
