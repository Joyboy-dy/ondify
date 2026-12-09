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
  album?: { id?: number; cover_xl?: string };
};

/**
 * The tracks Deezer knows under exactly this title and this artist (case, accents and
 * punctuation aside): a near match would give the track a stranger's cover or genre.
 */
export function sameDeezerTracks(title: string, artist: string, tracks: DeezerTrack[]) {
  const wantedTitle = normalize(title);
  const wantedArtist = normalize(artist);
  return tracks.filter(
    (track) =>
      normalize(track.title) === wantedTitle &&
      normalize(track.artist?.name ?? "") === wantedArtist,
  );
}

/** The album cover of the same track on Deezer, or null. */
export function deezerCoverFor(
  title: string,
  artist: string,
  tracks: DeezerTrack[],
): { url: string; page: string } | null {
  const track = sameDeezerTracks(title, artist, tracks).find((same) =>
    hasPicture(same.album?.cover_xl),
  );
  const url = track?.album?.cover_xl;
  return track && hasPicture(url) ? { url, page: track.link ?? "https://www.deezer.com" } : null;
}
