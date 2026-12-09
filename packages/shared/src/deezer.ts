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
