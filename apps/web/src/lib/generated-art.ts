// DiceBear styles, both CC0 1.0: Waves (DiceBear) and Notionists Neutral (Zoish).
// The lite core skips schema checks: the definitions and options are ours, never a visitor's.
import { Avatar, Style } from "@dicebear/core/lite";
import faces from "@dicebear/styles/notionists-neutral.json";
import waves from "@dicebear/styles/waves.json";

/** Deep tones of the brand's world (teal, rust, sable, plum, moss, ink, wine, stone): Waves
 *  draws lighter bands of the one it picks, so each cover keeps a single colour. Lin text keeps
 *  4.5:1 on every one, for the category tiles. */
const TONES = [
  "#24434e",
  "#a04e33",
  "#7a5c3c",
  "#4b3b5c",
  "#3e5a48",
  "#2f4a6b",
  "#6b3a3a",
  "#5a5048",
];
/** Lin, Sable and a stone grey: the ink faces read on all three. */
const FACE_TONES = ["#edebe6", "#d4b48c", "#c9c6c0"];

const coverStyle = new Style(waves);
const faceStyle = new Style(faces);

/** A cover for what has none (a track, an artist): the same seed always draws the same waves. */
export const coverArt = (seed: string) =>
  new Avatar(coverStyle, { seed, backgroundColor: TONES }).toDataUri();

/** One of the brand tones, always the same for a seed: a category tile's colour. */
export function toneFor(seed: string): string {
  let hash = 0;
  for (const char of seed) hash = (hash * 31 + char.charCodeAt(0)) >>> 0;
  return TONES[hash % TONES.length] ?? "#24434e";
}

/** The tones in order: a short fixed list (the genres) gets one each, never twice. */
export const toneAt = (index: number): string => TONES[index % TONES.length] ?? "#24434e";

/** A face for a person's account. */
export const faceArt = (seed: string) =>
  new Avatar(faceStyle, { seed, backgroundColor: FACE_TONES }).toDataUri();
