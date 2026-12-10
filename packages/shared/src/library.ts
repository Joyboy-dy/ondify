import { z } from "zod";
import type { ImageView, Paged } from "./catalog";

/**
 * Formats Ondify takes. MP3, and AAC in an M4A or MP4 file, are kept as they are: converting
 * them again would lose quality without saving room. Everything else (lossless WAV, FLAC, AIFF,
 * ALAC, and OGG, Opus or WMA, which some devices do not play) becomes AAC 256 kbit/s.
 */
export const AUDIO_FORMATS = [
  "wav",
  "flac",
  "aiff",
  "aif",
  "mp3",
  "m4a",
  "mp4",
  "aac",
  "ogg",
  "opus",
  "wma",
] as const;
export type AudioFormat = (typeof AUDIO_FORMATS)[number];
/** The accepted formats in words, for messages. */
export const FORMAT_NAMES = "WAV, FLAC, AIFF, MP3, M4A, AAC, OGG, Opus ou WMA";

export const GIB = 1024 ** 3;
/** Largest file one import accepts. */
export const MAX_UPLOAD_BYTES = 2 * GIB;

/** The format of a file from its name, or null when Ondify does not take it. */
export function audioFormatOf(fileName: string): AudioFormat | null {
  const extension = /\.([^.]+)$/.exec(fileName.toLowerCase())?.[1];
  return AUDIO_FORMATS.find((format) => format === extension) ?? null;
}

/** Title shown until the sheet is filled in: the file name, without extension or dashes. */
export function titleFromFileName(fileName: string): string {
  const base = fileName
    .replace(/\.[^.]+$/, "")
    .replace(/[_-]+/g, " ")
    .trim();
  return base || fileName;
}

const UNITS = ["o", "Ko", "Mo", "Go", "To"];
const decimal = new Intl.NumberFormat("fr-FR", { maximumFractionDigits: 1 });

/** "7,2 Go", "512 Mo": base 1024, as the operating systems show it. */
export function formatBytes(bytes: number): string {
  let value = Math.max(0, bytes);
  let unit = 0;
  while (value >= 1024 && unit < UNITS.length - 1) {
    value /= 1024;
    unit += 1;
  }
  return `${decimal.format(unit === 0 ? Math.round(value) : value)} ${UNITS[unit]}`;
}

/** "3:08", "1:02:45": a track's length as players show it. */
export function formatDuration(ms: number): string {
  const total = Math.max(0, Math.round(ms / 1000));
  const seconds = String(total % 60).padStart(2, "0");
  const minutes = Math.floor(total / 60) % 60;
  const hours = Math.floor(total / 3600);
  return hours > 0
    ? `${hours}:${String(minutes).padStart(2, "0")}:${seconds}`
    : `${minutes}:${seconds}`;
}

/** "il reste 2,8 Go sur les 10 Go", the reason given when an import is refused. */
export const roomLeft = ({ usedBytes, quotaBytes }: Usage) =>
  `il reste ${formatBytes(Math.max(0, quotaBytes - usedBytes))} sur les ${formatBytes(quotaBytes)}`;

export const TRACK_STATUSES = [
  "UPLOADING",
  "DOWNLOADING",
  "PROCESSING",
  "READY",
  "FAILED",
] as const;
export type TrackStatus = (typeof TRACK_STATUSES)[number];

/** One line of Admin · Importer. Sizes in bytes. */
export type ImportRow = {
  id: string;
  originalName: string;
  title: string;
  cover: ImageView | null;
  status: TrackStatus;
  sourceFormat: string;
  sourceBytes: number;
  audioFormat: string | null;
  audioBytes: number | null;
  progress: number;
  error: string | null;
  isAi: boolean;
  /** The link it was imported from, null for a file sent from the computer. */
  sourceUrl: string | null;
  /** When a link import held back by a pause on the platform is tried again. */
  retryAt: string | null;
  createdAt: string;
};

/** A kept file is stored byte for byte: listeners receive a converted one when sizes differ. */
export const wasConverted = (track: { sourceBytes: number; audioBytes: number | null }) =>
  track.audioBytes !== null && track.audioBytes !== track.sourceBytes;

export type Usage = { usedBytes: number; quotaBytes: number };

/** The latest imports first, one page at a time. */
export type ImportsPage = Paged<ImportRow> & {
  usage: Usage;
  /** Imports that failed, on every page: the broom clears them all at once. */
  failed: number;
  /** The downloader is set up: Admin · Importer offers to paste a link. */
  linkImport: boolean;
};

/** A link pasted in Admin · Importer: a track, an album or a playlist. */
export const linkImportSchema = z.strictObject({
  url: z
    .string()
    .trim()
    .max(2000)
    .pipe(z.url({ protocol: /^https?$/ })),
});

/**
 * Answer of a pasted link: the tracks it adds, how many were already imported from it, and the
 * playlist a list (a playlist, an album) fills.
 */
export type LinkImportResponse = {
  title: string;
  rows: ImportRow[];
  known: number;
  /** The category a pasted playlist or album fills. */
  category: { id: string; name: string; created: boolean } | null;
};

/** Answer of an upload: a new track, or the track that already holds this file. */
export type ImportResponse =
  { outcome: "accepted"; row: ImportRow } | { outcome: "duplicate"; title: string };

export type StorageBackend = "rustfs" | "r2" | "other";

/** Admin · Stockage, for the super admin. */
export type StorageInfo = Usage & {
  trackCount: number;
  /** Average stored size of a track, null before the first one. */
  averageTrackBytes: number | null;
  /** Free space on the server's disk, null when it cannot be read. */
  serverFreeBytes: number | null;
  backend: StorageBackend;
};

export const trackPatchSchema = z.strictObject({ isAi: z.boolean() });

export const quotaSchema = z.object({ quotaGib: z.number().int().min(1).max(100_000) });
