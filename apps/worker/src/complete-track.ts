import {
  MAX_LYRICS_LENGTH,
  deezerCoverFor,
  nameKey,
  parseLyrics,
  pickLyrics,
  sameDeezerTracks,
  writeLyrics,
  type DeezerTrack,
  type LrclibRecord,
} from "@ondify/shared";
import { USER_AGENT, askDeezer, dropImage, storeDeezerImage } from "./deezer-image";
import { artistFromTags, genreFromTag, type Tags } from "./media";
import { prisma } from "./services";

/** Deezer's album genre ("Rap/Hip Hop" finds Rap), else a new genre of that name, placed last. */
async function genreOf(name: string): Promise<string> {
  const known = genreFromTag(
    name,
    await prisma.genre.findMany({ select: { id: true, name: true } }),
  );
  if (known) return known.id;
  const last = await prisma.genre.aggregate({ _max: { position: true } });
  const genre = await prisma.genre.upsert({
    where: { nameKey: nameKey(name) },
    create: { name, nameKey: nameKey(name), position: (last._max.position ?? 0) + 1 },
    update: {},
  });
  return genre.id;
}

/** The album cover and the album's genre of the same title by the same artist on Deezer. */
async function fromDeezer(
  trackId: string,
  title: string,
  artist: string,
  lacks: { cover: boolean; genre: boolean },
): Promise<void> {
  const search = async (q: string) =>
    (await askDeezer<{ data?: DeezerTrack[] }>("/search/track", { q, limit: "10" }))?.data ?? [];
  // The exact search misses some titles the plain one finds; the title and artist must match anyway.
  let tracks = await search(`artist:"${artist}" track:"${title}"`);
  if (sameDeezerTracks(title, artist, tracks).length === 0)
    tracks = await search(`${artist} ${title}`);
  const cover = lacks.cover ? deezerCoverFor(title, artist, tracks) : null;
  const id = cover ? await storeDeezerImage(cover.url, cover.page) : null;
  if (id) {
    const { count } = await prisma.track.updateMany({
      where: { id: trackId, coverId: null },
      data: { coverId: id },
    });
    if (count === 0) await dropImage(id);
  }
  const albumId = sameDeezerTracks(title, artist, tracks).find((same) => same.album?.id)?.album?.id;
  if (!lacks.genre || !albumId) return;
  const album = await askDeezer<{ genres?: { data?: { name: string }[] } }>(
    `/album/${albumId}`,
    {},
  );
  const name = album?.genres?.data?.[0]?.name?.trim();
  if (!name) return;
  await prisma.track.updateMany({
    where: { id: trackId, genreId: null },
    data: { genreId: await genreOf(name) },
  });
}

/** The lyrics LRCLIB holds for this recording, timed when it has them. */
async function fromLrclib(
  trackId: string,
  title: string,
  artist: string,
  durationMs: number,
): Promise<void> {
  const query = new URLSearchParams({ track_name: title, artist_name: artist });
  const response = await fetch(`https://lrclib.net/api/search?${query}`, {
    headers: { "user-agent": USER_AGENT, accept: "application/json" },
    signal: AbortSignal.timeout(15_000),
  });
  if (!response.ok) throw new Error(`LRCLIB answered ${response.status}.`);
  const text = pickLyrics(artist, durationMs, (await response.json()) as LrclibRecord[]);
  const lines = text ? parseLyrics(text) : [];
  const lyrics = writeLyrics(lines);
  if (lines.length === 0 || lyrics.length > MAX_LYRICS_LENGTH) return;
  await prisma.track.updateMany({
    where: { id: trackId, lyrics: null },
    data: { lyrics, lyricsDoubts: [], lyricsAlign: null },
  });
}

/**
 * Fills what a ready track lacks from open sources, by its title, artist and length: the album
 * cover and genre Deezer gives the same title by the same artist, and the lyrics LRCLIB holds.
 * Nothing close enough, nothing changes; what the admin set is never replaced. Safe to run again:
 * each step checks what is still missing.
 */
export async function completeTrack(trackId: string): Promise<void> {
  const track = await prisma.track.findUnique({
    where: { id: trackId },
    select: {
      status: true,
      title: true,
      durationMs: true,
      tags: true,
      coverId: true,
      genreId: true,
      lyrics: true,
      artist: { select: { name: true } },
    },
  });
  if (track?.status !== "READY") return;
  const artist = track.artist?.name ?? artistFromTags((track.tags ?? {}) as Tags);
  if (!artist) return;
  if (!track.coverId || !track.genreId) {
    await fromDeezer(trackId, track.title, artist, {
      cover: !track.coverId,
      genre: !track.genreId,
    });
  }
  if (!track.lyrics && track.durationMs) {
    await fromLrclib(trackId, track.title, artist, track.durationMs);
  }
}
