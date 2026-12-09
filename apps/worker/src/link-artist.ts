import { nameKey, rankDeezerArtists, type DeezerArtist } from "@ondify/shared";
import { askDeezer, dropImage, storeDeezerImage } from "./deezer-image";
import { artistFromTags, type Tags } from "./media";
import { prisma } from "./services";

/** Gives a new artist Deezer's photo of the most followed artist with exactly this name. */
async function givePhoto(artistId: string, name: string): Promise<void> {
  const found = await askDeezer<{ data?: DeezerArtist[] }>("/search/artist", {
    q: name,
    limit: "10",
  });
  const best = rankDeezerArtists(name, found?.data ?? []).find((ranked) => ranked.exact)?.artist;
  if (!best?.picture_xl) return;
  const id = await storeDeezerImage(best.picture_xl, best.link ?? "https://www.deezer.com");
  if (!id) return;
  // The admin may have chosen a photo meanwhile: theirs stays.
  const { count } = await prisma.artist.updateMany({
    where: { id: artistId, photoId: null },
    data: { photoId: id },
  });
  if (count === 0) await dropImage(id);
}

/**
 * A track imported from a link describes itself: its artist (created when new, with Deezer's
 * photo), its licence and its publication. The admin can change all of it on the sheet.
 */
export async function describeFromLink(trackId: string, tags: Tags): Promise<void> {
  const track = await prisma.track.findUnique({ where: { id: trackId } });
  if (!track?.sourceUrl) return;
  let artistId = track.artistId;
  const name = artistId ? null : artistFromTags(tags);
  if (name) {
    const key = nameKey(name);
    const artist = await prisma.artist.upsert({
      where: { nameKey: key },
      create: { name, nameKey: key },
      update: {},
    });
    artistId = artist.id;
    if (!artist.photoId) {
      await givePhoto(artist.id, name).catch((error) =>
        console.warn(`No Deezer photo for artist ${artist.id}`, error),
      );
    }
  }
  await prisma.track.update({
    where: { id: trackId },
    data: {
      artistId,
      license: track.license ?? "rights-reserved",
      publishedAt: track.publishedAt ?? new Date(),
    },
  });
}
