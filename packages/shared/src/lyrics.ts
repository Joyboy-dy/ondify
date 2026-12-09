import { z } from "zod";
import type { TrackCard } from "./listen";

/** One sung line: its start in the track, or null while it is not set yet. */
export type LyricLine = { timeMs: number | null; text: string };

/** Longest lyrics the admin may paste, in characters. */
export const MAX_LYRICS_LENGTH = 20_000;

const STAMP = /\[(\d{1,3}):(\d{2})(?:[.:](\d{1,3}))?\]/g;
const LEADING_STAMPS = /^(?:\s*\[\d{1,3}:\d{2}(?:[.:]\d{1,3})?\])+/;

function stampMs(minutes: string, seconds: string, fraction = ""): number {
  // "05" is 50 hundredths, "5" is 500 thousandths: the fraction reads as a decimal part.
  const ms = fraction ? Math.round(Number(`0.${fraction}`) * 1000) : 0;
  return Number(minutes) * 60_000 + Number(seconds) * 1000 + ms;
}

/**
 * Reads pasted lyrics, plain or LRC. Kept: the sung lines, in order. Dropped: empty lines, LRC
 * metadata (`[ar:…]`) and the section marks AI generators write (`[Chorus]`, `[Couplet 1]`),
 * which nobody sings. A line with several stamps (a repeated chorus) appears once per stamp.
 */
export function parseLyrics(source: string): LyricLine[] {
  const lines: LyricLine[] = [];
  for (const raw of source.split(/\r?\n/)) {
    const stamps = LEADING_STAMPS.exec(raw)?.[0] ?? "";
    const text = raw.slice(stamps.length).trim();
    if (!text || /^\[[^\]]*\]$/.test(text)) continue;
    const times = [...stamps.matchAll(STAMP)].map(([, m = "0", s = "0", f]) => stampMs(m, s, f));
    if (times.length === 0) lines.push({ timeMs: null, text });
    for (const timeMs of times) lines.push({ timeMs, text });
  }
  // Repeated stamps come out of order: lines with a time follow the music.
  return lines.every((line) => line.timeMs !== null)
    ? lines.sort((a, b) => (a.timeMs ?? 0) - (b.timeMs ?? 0))
    : lines;
}

/** "01:07.25": the stamp LRC writes, to the hundredth. */
export function formatStamp(ms: number): string {
  const hundredths = Math.round(Math.max(0, ms) / 10);
  const minutes = Math.floor(hundredths / 6000);
  const seconds = Math.floor(hundredths / 100) % 60;
  const rest = hundredths % 100;
  return `${String(minutes).padStart(2, "0")}:${String(seconds).padStart(2, "0")}.${String(rest).padStart(2, "0")}`;
}

/** The lines as stored: each placed line keeps its stamp, so a half-done placing is not lost. */
export const writeLyrics = (lines: LyricLine[]): string =>
  lines
    .map((line) => (line.timeMs === null ? line.text : `[${formatStamp(line.timeMs)}]${line.text}`))
    .join("\n");

/** Live lyrics need every line placed; otherwise they read as plain text. */
export const isTimed = (lines: LyricLine[]): boolean =>
  lines.length > 0 && lines.every((line) => line.timeMs !== null);

/** The line being sung at `positionMs`, or -1 before the first one. Lines are in time order. */
export function lineAt(lines: LyricLine[], positionMs: number): number {
  let low = 0;
  let high = lines.length - 1;
  let found = -1;
  while (low <= high) {
    const middle = (low + high) >> 1;
    const time = lines[middle]?.timeMs ?? Number.POSITIVE_INFINITY;
    if (time <= positionMs) {
      found = middle;
      low = middle + 1;
    } else {
      high = middle - 1;
    }
  }
  return found;
}

const INTRO_MS = 3_000;
const GAP_MS = 10_000;
// A line is rarely sung for longer: past that, the music plays on its own.
const SUNG_MS = 6_000;

/** Where the music plays without words, as indexes of the line they follow: -1 for an intro,
 *  `i` for a long gap after line `i`. The player shows a quiet pause there. */
export function interludes(lines: LyricLine[]): number[] {
  const found = (lines[0]?.timeMs ?? 0) > INTRO_MS ? [-1] : [];
  lines.forEach((line, index) => {
    const next = lines[index + 1]?.timeMs;
    if (next != null && line.timeMs != null && next - line.timeMs > GAP_MS) found.push(index);
  });
  return found;
}

/** How far into the pause after line `after` the music is, from 0 to 1; null while words are
 *  sung there. */
export function interludeProgress(
  lines: LyricLine[],
  after: number,
  positionMs: number,
): number | null {
  const start = after === -1 ? 0 : (lines[after]?.timeMs ?? 0) + SUNG_MS;
  const end = lines[after + 1]?.timeMs;
  if (end == null || positionMs < start || positionMs >= end) return null;
  return (positionMs - start) / (end - start);
}

/** What the admin saves: the lyrics, and the lines still to check after an automatic placing. */
export const lyricsSaveSchema = z.strictObject({
  text: z.string().max(MAX_LYRICS_LENGTH),
  doubts: z.array(z.number().int().min(0)).max(2000).default([]),
});
export type LyricsSave = z.input<typeof lyricsSaveSchema>;

export type LyricsAlignState = "PENDING" | "DONE" | "FAILED";

/** The lyrics page of the admin. */
export type LyricsView = {
  lines: LyricLine[];
  doubts: number[];
  align: LyricsAlignState | null;
};

/** How far a track's lyrics are, for its sheet. */
export type LyricsSummary = { lines: number; timed: boolean };

export type TrackLyricsPage = { track: TrackCard; lyrics: LyricsView };

/** What the player shows under a track. */
export type TrackLyrics = { lines: LyricLine[] };
