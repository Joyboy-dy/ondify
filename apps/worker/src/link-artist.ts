import { getUsage } from "@ondify/db";
import { MAX_IMAGE_BYTES, nameKey, rankDeezerArtists, type DeezerArtist } from "@ondify/shared";
import { artistFromTags, type Tags } from "./media";
import { prisma, s3 } from "./services";

const USER_AGENT = "Ondify/1.0";

/** Deezer's photo of the most followed artist with exactly this name, or null. */
async function deezerPhoto(name: string): Promise<{ bytes: Uint8Array; page: string } | null> {
  const query = new URLSearchParams({ q: name, limit: "10" });
  const found = await fetch(`https://api.deezer.com/search/artist?${query}`, {
    headers: { "user-agent": USER_AGENT, accept: "application/json" },
    signal: AbortSignal.timeout(10_000),
  });
  if (!found.ok) return null;
  const { data } = (await found.json()) as { data?: DeezerArtist[] };
  const best = rankDeezerArtists(name, data ?? []).find((ranked) => ranked.exact)?.artist;
  if (!best?.picture_xl) return null;
  const host = new URL(best.picture_xl).hostname;
  if (host !== "dzcdn.net" && !host.endsWith(".dzcdn.net")) return null;

  const picture = await fetch(best.picture_xl, {
    headers: { "user-agent": USER_AGENT },
    redirect: "error",
    signal: AbortSignal.timeout(20_000),
  });
  const bytes = new Uint8Array(await picture.arrayBuffer());
  // Deezer serves JPEG: anything else, or anything larger than an admin may send, is left out.
  const jpeg = bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff;
  if (!picture.ok || !jpeg || bytes.byteLength > MAX_IMAGE_BYTES) return null;
  return { bytes, page: best.link ?? "https://www.deezer.com" };
}

async function givePhoto(artistId: string, name: string): Promise<void> {
  const photo = await deezerPhoto(name);
  if (!photo) return;
  // shortcut: checked without the quota lock, like the API's saveImage; a photo is small.
  const usage = await getUsage(prisma);
  if (usage.usedBytes + photo.bytes.byteLength > usage.quotaBytes) return;

  const id = crypto.randomUUID();
  const key = `images/${id}.jpg`;
  await s3.write(key, photo.bytes, { type: "image/jpeg" });
  await prisma.image.create({
    data: {
      id,
      key,
      contentType: "image/jpeg",
      bytes: BigInt(photo.bytes.byteLength),
      source: "DEEZER",
      sourceUrl: photo.page,
    },
  });
  // The admin may have chosen a photo meanwhile: theirs stays.
  const { count } = await prisma.artist.updateMany({
    where: { id: artistId, photoId: null },
    data: { photoId: id },
  });
  if (count === 0) {
    await prisma.image.delete({ where: { id } });
    await s3.delete(key);
  }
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
