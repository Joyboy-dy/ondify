import { sameArtist } from "./catalog";

/** A record of LRCLIB (lrclib.net), the open lyrics database, as its search lists it. */
export type LrclibRecord = {
  artistName: string;
  /** In seconds. */
  duration: number;
  plainLyrics: string | null;
  syncedLyrics: string | null;
};

/** LRCLIB's own tolerance between a record's length and the file's. */
const CLOSE_MS = 2000;

/**
 * The lyrics LRCLIB holds for this recording: from the records by this artist whose length is
 * within 2 s of the track's (another cut of the song would put every line out of time), the
 * closest timed ones, else the closest plain ones. Null for nothing close enough or an
 * instrumental, whose records carry no lyrics.
 */
export function pickLyrics(
  artist: string,
  durationMs: number,
  records: LrclibRecord[],
): string | null {
  const gap = (record: LrclibRecord) => Math.abs(record.duration * 1000 - durationMs);
  const close = records
    .filter((record) => sameArtist(artist, record.artistName))
    .filter((record) => gap(record) <= CLOSE_MS)
    .sort((a, b) => gap(a) - gap(b));
  return (
    close.find((record) => record.syncedLyrics?.trim())?.syncedLyrics ??
    close.find((record) => record.plainLyrics?.trim())?.plainLyrics ??
    null
  );
}
