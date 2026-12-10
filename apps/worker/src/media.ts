/** ffprobe and ffmpeg: what a file holds, its conversion to AAC, its embedded cover. */

/** A problem with the file itself: retrying will not help, and the message is for the admin. */
export class MediaError extends Error {}

import { normalize } from "@ondify/shared";

export type Tags = {
  title?: string;
  artist?: string;
  album?: string;
  genre?: string;
  /** The main artist when several sing: Reclip writes the platform's first one here. */
  album_artist?: string;
};
const TAG_NAMES = new Set(["title", "artist", "album", "genre", "album_artist"]);

export type Probe = {
  durationMs: number | null;
  /** Codec of the first audio stream, null when there is none. */
  codec: string | null;
  tags: Tags;
  /** Codec of the embedded cover picture, null without one. */
  cover: string | null;
  /** A moving picture comes with the sound (a clip in MP4): only the sound is wanted. */
  film: boolean;
};

type FfprobeStream = {
  codec_type?: string;
  codec_name?: string;
  tags?: Record<string, string>;
  disposition?: { attached_pic?: number };
};
type FfprobeOutput = {
  streams?: FfprobeStream[];
  format?: { duration?: string; tags?: Record<string, string> };
};

/** The admin's genre named by the file's tag: "Hip-Hop/Rap" finds Rap, "electro" finds Électro. */
export function genreFromTag<T extends { name: string }>(tag: string | undefined, genres: T[]) {
  const parts = new Set(
    (tag ?? "")
      .split(/[/;,|]/)
      .map(normalize)
      .filter(Boolean),
  );
  return genres.find((genre) => parts.has(normalize(genre.name))) ?? null;
}

/** The artist a file names. YouTube channels lose their suffix: "DamsoVEVO", "Damso - Topic". */
export function artistFromTags(tags: Tags): string | null {
  const name = (tags.album_artist ?? tags.artist ?? "")
    .replace(/\s+-\s+Topic$/i, "")
    .replace(/(?<=\S)VEVO$/, "")
    .trim();
  return name || null;
}

/** Reads ffprobe's JSON. Tag names vary in case between formats (TITLE, title). */
export function parseProbe(output: FfprobeOutput): Probe {
  const streams = output.streams ?? [];
  const audio = streams.find((s) => s.codec_type === "audio");
  const picture = streams.find(
    (s) => s.codec_type === "video" && s.disposition?.attached_pic === 1,
  );
  const raw = { ...audio?.tags, ...output.format?.tags };
  const tags: Tags = {};
  for (const [key, value] of Object.entries(raw)) {
    // FLAC and Ogg spell it ALBUMARTIST.
    const name = key.toLowerCase().replace(/^albumartist$/, "album_artist");
    if (TAG_NAMES.has(name) && value.trim()) tags[name as keyof Tags] = value.trim();
  }
  const seconds = Number(output.format?.duration);
  return {
    durationMs: Number.isFinite(seconds) && seconds > 0 ? Math.round(seconds * 1000) : null,
    codec: audio?.codec_name ?? null,
    tags,
    cover: picture?.codec_name ?? null,
    film: streams.some((s) => s.codec_type === "video" && s.disposition?.attached_pic !== 1),
  };
}

/**
 * MP3, and AAC in M4A or MP4, are kept as they are; everything else (WAV, FLAC, ALAC…) becomes
 * AAC. A film is never kept: its picture would be stored and sent with every listen.
 */
export const keepsItsAudio = (format: string, codec: string, film = false) =>
  !film &&
  ((format === "mp3" && codec === "mp3") ||
    ((format === "m4a" || format === "mp4") && codec === "aac"));

/**
 * A bare .aac file, or the AAC sound of a film, only needs an M4A box around its audio:
 * re-encoding it would lose quality.
 */
export const rewrapsItsAudio = (format: string, codec: string, film = false) =>
  codec === "aac" && (format === "aac" || film);

/** Percent done from one line of `ffmpeg -progress`, or null when the line says nothing. */
export function progressFrom(line: string, durationMs: number | null): number | null {
  const match = /^out_time_us=(\d+)$/.exec(line.trim());
  if (!match || !durationMs) return null;
  return Math.min(99, Math.floor((Number(match[1]) / 1000 / durationMs) * 100));
}

async function run(command: string[], onLine?: (line: string) => void): Promise<string> {
  const child = Bun.spawn(command, { stdout: "pipe", stderr: "pipe" });
  // Read both pipes at once: a full stderr pipe would otherwise block the child.
  const errors = new Response(child.stderr).text();
  const decoder = new TextDecoder();
  let output = "";
  let partial = "";
  for await (const chunk of child.stdout) {
    const text = decoder.decode(chunk, { stream: true });
    output += text;
    if (!onLine) continue;
    const lines = (partial + text).split("\n");
    partial = lines.pop() ?? "";
    for (const line of lines) onLine(line);
  }
  if ((await child.exited) !== 0) {
    throw new Error(`${command[0]} failed: ${(await errors).slice(-500)}`);
  }
  return output;
}

/** Reads what a file holds. A file ffprobe cannot read is damaged: no retry will fix it. */
export async function probe(path: string): Promise<Probe> {
  const json = await run([
    "ffprobe",
    "-v",
    "error",
    "-print_format",
    "json",
    "-show_format",
    "-show_streams",
    path,
  ]).catch((error: unknown) => {
    throw new MediaError(String(error));
  });
  return parseProbe(JSON.parse(json) as FfprobeOutput);
}

/**
 * Converts the first audio stream to AAC 256 kbit/s in M4A, tags kept, ready to stream. With
 * `rewrap`, the AAC stream is copied as it is into the M4A file.
 */
export async function convertToAac(
  input: string,
  output: string,
  durationMs: number | null,
  onProgress: (percent: number) => void,
  rewrap = false,
): Promise<void> {
  await run(
    [
      "ffmpeg",
      "-nostdin",
      "-v",
      "error",
      "-y",
      "-i",
      input,
      "-map",
      "0:a:0",
      "-map_metadata",
      "0",
      ...(rewrap ? ["-c:a", "copy"] : ["-c:a", "aac", "-b:a", "256k"]),
      "-movflags",
      "+faststart",
      "-progress",
      "pipe:1",
      output,
    ],
    (line) => {
      const percent = progressFrom(line, durationMs);
      if (percent !== null) onProgress(percent);
    },
  );
}

/** Copies the embedded cover out as it is (JPEG, PNG), or re-encodes other formats to JPEG. */
export async function extractCover(
  input: string,
  dir: string,
  codec: string,
): Promise<{ path: string; type: string; extension: string }> {
  const kept = codec === "png" ? "png" : codec === "mjpeg" ? "jpg" : null;
  const extension = kept ?? "jpg";
  const path = `${dir}/cover.${extension}`;
  await run([
    "ffmpeg",
    "-nostdin",
    "-v",
    "error",
    "-y",
    "-i",
    input,
    "-an",
    "-map",
    "0:v:0",
    "-frames:v",
    "1",
    ...(kept ? ["-c:v", "copy"] : []),
    path,
  ]);
  return { path, type: extension === "png" ? "image/png" : "image/jpeg", extension };
}
