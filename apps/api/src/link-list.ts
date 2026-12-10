// A list pasted as a link (a playlist, an album, an artist): what names it, the tracks an artist
// page brings, and the cover its platform shows for the category made from a playlist, from public
// pages and APIs, with no account and no key. Albums and other platforms keep the automatic cover,
// made from their tracks' covers.
import { hasPicture } from "@ondify/shared";
import { prisma } from "./db";
import { deleteImage, fetchAllowedImage, saveImage } from "./images";
import { USER_AGENT } from "./lookup";

const SPOTIFY_PLAYLIST =
  /^https:\/\/open\.spotify\.com\/(?:intl-[a-z-]+\/)?playlist\/[a-z0-9]+(?:[/?#]|$)/i;
const DEEZER_PLAYLIST =
  /^https:\/\/(?:www\.)?deezer\.com\/(?:[a-z-]+\/)?playlist\/(\d+)(?:[/?#]|$)/i;

const SPOTIFY_ARTIST =
  /^https:\/\/open\.spotify\.com\/(?:intl-[a-z-]+\/)?artist\/([a-z0-9]+)(?:[/?#]|$)/i;
const DEEZER_ARTIST = /^https:\/\/(?:www\.)?deezer\.com\/(?:[a-z-]+\/)?artist\/(\d+)(?:[/?#]|$)/i;
const APPLE_ARTIST =
  /^https:\/\/music\.apple\.com\/([a-z]{2})\/artist\/(?:[^/?#]+\/)?(?:id)?(\d+)(?:[/?#]|$)/i;

/** How many tracks an artist link brings: the popular ones its platform shows first. */
const ARTIST_TRACKS = 10;

type ArtistList = { title: string; entries: { url: string; title: string | null }[] };

const labelOf = (by: string | undefined, title: string | undefined) =>
  by && title ? `${by} - ${title}` : (title ?? null);

/**
 * The popular tracks behind an artist page, read by Ondify because Reclip takes only tracks,
 * albums and playlists; each track then downloads through Reclip like any other. Null when the
 * link names no artist; throws when the platform does not answer.
 * shortcut: short share links (spotify.link) of an artist are not followed, paste the full link.
 */
export async function artistTracks(link: string): Promise<ArtistList | null> {
  const spotify = SPOTIFY_ARTIST.exec(link);
  const deezer = DEEZER_ARTIST.exec(link);
  const apple = APPLE_ARTIST.exec(link);
  if (spotify) {
    const html = await readPage(`https://open.spotify.com/embed/artist/${spotify[1]}`, "text");
    return spotifyArtist(html as string);
  }
  if (deezer) {
    const body = (await readPage(
      `https://api.deezer.com/artist/${deezer[1]}/top?limit=${ARTIST_TRACKS}`,
      "json",
    )) as { data?: { id: number; title?: string; artist?: { name?: string } }[] };
    const tracks = body.data ?? [];
    return {
      title: tracks[0]?.artist?.name ?? "",
      entries: tracks.map((track) => ({
        url: `https://www.deezer.com/track/${track.id}`,
        title: labelOf(track.artist?.name, track.title),
      })),
    };
  }
  if (apple) {
    const [, country, id] = apple;
    const body = (await readPage(
      `https://itunes.apple.com/lookup?id=${id}&entity=song&limit=${ARTIST_TRACKS}&country=${country}`,
      "json",
    )) as {
      results?: {
        wrapperType?: string;
        artistName?: string;
        trackName?: string;
        trackId?: number;
      }[];
    };
    const results = body.results ?? [];
    return {
      title: results.find((r) => r.wrapperType === "artist")?.artistName ?? "",
      entries: results
        .filter((r) => r.wrapperType === "track" && r.trackId)
        .map((r) => ({
          url: `https://music.apple.com/${country}/song/${r.trackId}`,
          title: labelOf(r.artistName, r.trackName),
        })),
    };
  }
  return null;
}

/** The popular tracks listed in the `__NEXT_DATA__` of Spotify's public artist embed. */
export function spotifyArtist(html: string): ArtistList {
  const data = /<script id="__NEXT_DATA__" type="application\/json">([\s\S]*?)<\/script>/.exec(
    html,
  );
  if (!data?.[1]) throw new Error("No data in Spotify's artist page");
  const entity = (
    JSON.parse(data[1]) as {
      props?: { pageProps?: { state?: { data?: { entity?: SpotifyEntity } } } };
    }
  ).props?.pageProps?.state?.data?.entity;
  return {
    title: entity?.name ?? "",
    entries: (entity?.trackList ?? []).flatMap((track) => {
      const id = track.uri?.replace(/^spotify:track:/, "");
      if (!id || id === track.uri) return [];
      // Spotify joins artists with a no-break space after the comma.
      const by = track.subtitle?.replaceAll("\u00a0", " ");
      return [{ url: `https://open.spotify.com/track/${id}`, title: labelOf(by, track.title) }];
    }),
  };
}

type SpotifyEntity = {
  name?: string;
  trackList?: { uri?: string; title?: string; subtitle?: string }[];
};

async function readPage(url: string, as: "text" | "json"): Promise<unknown> {
  const response = await fetch(url, {
    headers: { "user-agent": USER_AGENT },
    signal: AbortSignal.timeout(10_000),
  });
  if (!response.ok) throw new Error(`${url} answered ${response.status}`);
  return as === "text" ? response.text() : response.json();
}

/**
 * A pasted list's address without what only tells who shared it, so that pasting it again finds
 * the category it made.
 */
export function listKey(link: string): string {
  const url = new URL(link);
  url.hash = "";
  for (const param of [...url.searchParams.keys()]) {
    if (param === "si" || param.startsWith("utm_")) url.searchParams.delete(param);
  }
  return url.toString();
}

/** Where to ask for a pasted list's own cover, when its platform has one to give. */
export function coverLookupOf(link: string) {
  if (SPOTIFY_PLAYLIST.test(link)) {
    return {
      lookup: `https://open.spotify.com/oembed?url=${encodeURIComponent(link)}`,
      source: "SPOTIFY" as const,
    };
  }
  const deezer = DEEZER_PLAYLIST.exec(link);
  return deezer
    ? { lookup: `https://api.deezer.com/playlist/${deezer[1]}`, source: "DEEZER" as const }
    : null;
}

/**
 * Copies the cover a platform shows for a pasted playlist onto the category made from it, unless
 * the admin chose another meanwhile. Best effort: without it, the tracks' covers show.
 */
export async function coverFromLink(categoryId: string, link: string): Promise<void> {
  const found = coverLookupOf(link);
  if (!found) return;
  const response = await fetch(found.lookup, {
    headers: { "user-agent": USER_AGENT, accept: "application/json" },
    signal: AbortSignal.timeout(10_000),
  });
  if (!response.ok) return;
  const body = (await response.json()) as { thumbnail_url?: string; picture_xl?: string };
  // shortcut: Spotify's oEmbed gives a 300 px cover, a little soft at 200 px on a sharp screen;
  // its Web API gives 640 px but needs an app key, worth it if covers look blurred.
  const picture = found.source === "SPOTIFY" ? body.thumbnail_url : body.picture_xl;
  if (!hasPicture(picture)) return;
  const image = await saveImage(await fetchAllowedImage(picture, USER_AGENT), {
    source: found.source,
    sourceUrl: link,
  });
  const { count } = await prisma.category.updateMany({
    where: { id: categoryId, coverId: null },
    data: { coverId: image.id },
  });
  if (count === 0) await deleteImage(image);
}
