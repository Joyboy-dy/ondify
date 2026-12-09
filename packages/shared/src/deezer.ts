import { normalize } from "./catalog";

/** An artist as Deezer's public API describes it. */
export type DeezerArtist = {
  name: string;
  link?: string;
  picture_medium?: string;
  picture_xl?: string;
  nb_fan?: number;
};

/** Deezer leaves an empty segment ("/artist//", "/misc//") in the address of a missing picture. */
export const hasPicture = (url: string | undefined): url is string =>
  !!url && !/\/images\/[a-z]+\/\//.test(url);

/**
 * Artists with a photo, those named exactly `name` first (case, accents and punctuation aside),
 * then the most followed: a homonym with few fans rarely is the one meant.
 */
export function rankDeezerArtists(name: string, artists: DeezerArtist[]) {
  const wanted = normalize(name);
  return artists
    .filter((artist) => hasPicture(artist.picture_xl))
    .map((artist) => ({ artist, exact: normalize(artist.name) === wanted }))
    .sort(
      (a, b) =>
        Number(b.exact) - Number(a.exact) || (b.artist.nb_fan ?? 0) - (a.artist.nb_fan ?? 0),
    );
}

/** A track as Deezer's search describes it. */
export type DeezerTrack = {
  title: string;
  link?: string;
  artist?: { name: string };
  album?: { cover_xl?: string };
};

/**
 * The album cover of the track Deezer knows under exactly this title and this artist (case,
 * accents and punctuation aside), or null: a near match would give the track a stranger's cover.
 */
export function deezerCoverFor(
  title: string,
  artist: string,
  tracks: DeezerTrack[],
): { url: string; page: string } | null {
  const wantedTitle = normalize(title);
  const wantedArtist = normalize(artist);
  for (const track of tracks) {
    const url = track.album?.cover_xl;
    if (
      hasPicture(url) &&
      normalize(track.title) === wantedTitle &&
      normalize(track.artist?.name ?? "") === wantedArtist
    ) {
      return { url, page: track.link ?? "https://www.deezer.com" };
    }
  }
  return null;
}
