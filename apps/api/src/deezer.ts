// Pictures from Deezer's public API: no account and no key, for personal use, credited
// "Deezer". Nothing is copied until the admin chooses.
import {
  hasPicture,
  normalize,
  rankDeezerArtists,
  type DeezerArtist,
  type ImageProposal,
} from "@ondify/shared";
import { USER_AGENT } from "./lookup";

const API = "https://api.deezer.com";

type Picture = { picture_medium?: string; picture_xl?: string };
export type DeezerGenre = Picture & { id: number; name: string };
export type DeezerPlaylist = Picture & { title: string; link: string };

async function deezer<T>(path: string): Promise<T[]> {
  const response = await fetch(`${API}${path}`, {
    headers: { "user-agent": USER_AGENT, accept: "application/json" },
    signal: AbortSignal.timeout(10_000),
  });
  if (!response.ok) throw new Error(`Deezer answered ${response.status}`);
  const body = (await response.json()) as { data?: T[]; error?: unknown };
  if (body.error) throw new Error("Deezer refused the request");
  return body.data ?? [];
}

function proposal(picture: Picture, label: string, sourceUrl: string): ImageProposal | null {
  const { picture_medium: thumbUrl, picture_xl: fullUrl } = picture;
  if (!thumbUrl || !hasPicture(fullUrl)) return null;
  return { thumbUrl, fullUrl, label, sourceUrl, author: null, license: null };
}

/** Genre pictures whose name matches first, then playlist covers found for the name. */
export function moodProposals(
  name: string,
  genres: DeezerGenre[],
  playlists: DeezerPlaylist[],
): ImageProposal[] {
  const wanted = normalize(name);
  const matching = genres.filter((genre) => {
    const own = normalize(genre.name);
    return genre.id !== 0 && own !== "" && (own.includes(wanted) || wanted.includes(own));
  });
  return [
    ...matching.map((genre) =>
      proposal(genre, `Genre · ${genre.name}`, `https://www.deezer.com/fr/channels/explore`),
    ),
    ...playlists.map((playlist) =>
      proposal(playlist, `Playlist · ${playlist.title}`, playlist.link),
    ),
  ]
    .filter((found): found is ImageProposal => found !== null)
    .slice(0, 12);
}

/** Covers for a category or a genre, from what Deezer shows under that name. */
export async function searchMoodCovers(name: string): Promise<ImageProposal[]> {
  const [genres, playlists] = await Promise.all([
    deezer<DeezerGenre>("/genre"),
    deezer<DeezerPlaylist>(`/search/playlist?q=${encodeURIComponent(name)}&limit=12`),
  ]);
  return moodProposals(name, genres, playlists);
}

type DeezerTrack = {
  link: string;
  artist?: { name: string };
  album?: { title: string; cover_medium?: string; cover_xl?: string };
};

/** Photos of the artists Deezer knows by this name: its namesakes when it has some (its search
 *  also returns related artists), every artist found otherwise. */
export async function searchDeezerArtists(name: string): Promise<ImageProposal[]> {
  const query = new URLSearchParams({ q: name, limit: "10" });
  const ranked = rankDeezerArtists(name, await deezer<DeezerArtist>(`/search/artist?${query}`));
  const namesakes = ranked.filter((found) => found.exact);
  return (namesakes.length > 0 ? namesakes : ranked).flatMap(({ artist }) => {
    const found = proposal(artist, artist.name, artist.link ?? "https://www.deezer.com");
    return found ? [found] : [];
  });
}

/** Album covers of the tracks Deezer finds with this title (and this artist, when known). */
export async function searchDeezerCovers(
  title: string,
  artist: string | null,
): Promise<ImageProposal[]> {
  // Quotes would end Deezer's phrase search early.
  const phrase = (text: string) => `"${text.replaceAll('"', " ")}"`;
  const q = [artist ? `artist:${phrase(artist)}` : null, `track:${phrase(title)}`]
    .filter(Boolean)
    .join(" ");
  const tracks = await deezer<DeezerTrack>(`/search?${new URLSearchParams({ q, limit: "15" })}`);
  const seen = new Set<string>();
  const covers: ImageProposal[] = [];
  for (const { album, artist: by, link } of tracks) {
    if (!album?.cover_xl || seen.has(album.cover_xl)) continue;
    seen.add(album.cover_xl);
    const label = [album.title, by?.name].filter(Boolean).join(" · ");
    const found = proposal(
      { picture_medium: album.cover_medium, picture_xl: album.cover_xl },
      label,
      link,
    );
    if (found) covers.push(found);
  }
  return covers.slice(0, 8);
}

/** Deezer's proposals, then another source's. Null only when both fail. */
export async function deezerFirst(
  fromDeezer: Promise<ImageProposal[]>,
  other: Promise<ImageProposal[]>,
): Promise<ImageProposal[] | null> {
  const [first, second] = await Promise.allSettled([fromDeezer, other]);
  if (first.status === "rejected" && second.status === "rejected") return null;
  return [first, second].flatMap((found) => (found.status === "fulfilled" ? found.value : []));
}
