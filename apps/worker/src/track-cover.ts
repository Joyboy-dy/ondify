import { deezerCoverFor, type DeezerTrack } from "@ondify/shared";
import { askDeezer, dropImage, storeDeezerImage } from "./deezer-image";
import { prisma } from "./services";

/**
 * A track that arrived without a cover gets the album cover Deezer gives the same title by the
 * same artist. Nothing close enough, nothing changes: the admin can still choose one.
 */
export async function giveCover(trackId: string, title: string, artist: string): Promise<void> {
  const found = await askDeezer<{ data?: DeezerTrack[] }>("/search/track", {
    q: `artist:"${artist}" track:"${title}"`,
    limit: "10",
  });
  const cover = deezerCoverFor(title, artist, found?.data ?? []);
  if (!cover) return;
  const id = await storeDeezerImage(cover.url, cover.page);
  if (!id) return;
  // The admin may have chosen a cover meanwhile: theirs stays.
  const { count } = await prisma.track.updateMany({
    where: { id: trackId, coverId: null },
    data: { coverId: id },
  });
  if (count === 0) await dropImage(id);
}
