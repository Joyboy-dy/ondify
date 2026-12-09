// Pictures from Deezer's public API: no account and no key, for personal use, credited
// "Deezer". Nothing is copied until the admin chooses.
import { normalize, type ImageProposal } from "@ondify/shared";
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
  // Deezer leaves "/misc//" in the address of a genre that has no picture.
  if (!thumbUrl || !fullUrl || fullUrl.includes("/misc//")) return null;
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
