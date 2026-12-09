// A list pasted as a link (a playlist, an album): what names it, and the cover its platform shows
// for the category made from it, from Spotify's public oEmbed or Deezer's public API, with no
// account and no key. Albums and other platforms keep the automatic cover, made from their
// tracks' covers.
import { hasPicture } from "@ondify/shared";
import { prisma } from "./db";
import { deleteImage, fetchAllowedImage, saveImage } from "./images";
import { USER_AGENT } from "./lookup";

const SPOTIFY_PLAYLIST =
  /^https:\/\/open\.spotify\.com\/(?:intl-[a-z-]+\/)?playlist\/[a-z0-9]+(?:[/?#]|$)/i;
const DEEZER_PLAYLIST =
  /^https:\/\/(?:www\.)?deezer\.com\/(?:[a-z-]+\/)?playlist\/(\d+)(?:[/?#]|$)/i;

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
