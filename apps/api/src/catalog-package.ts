import type { PackageManifest, PackagePlan, PackageResult } from "@ondify/shared";
import { prisma } from "./db";
import { s3 } from "./storage";

/** Every file the manifest's rows point at must travel in the package. */
export function missingFromPackage(manifest: PackageManifest): string[] {
  const carried = new Set(manifest.files.map((file) => file.key));
  const needed = [...manifest.tracks.map((t) => t.audioKey), ...manifest.images.map((i) => i.key)];
  return needed.filter((key) => !carried.has(key));
}

/** Tracks already here (same file, or same row) are left alone. */
async function newTracks(manifest: PackageManifest) {
  const known = await prisma.track.findMany({
    where: {
      OR: [
        { id: { in: manifest.tracks.map((t) => t.id) } },
        {
          fingerprint: {
            in: manifest.tracks.flatMap((t) => (t.fingerprint ? [t.fingerprint] : [])),
          },
        },
      ],
    },
    select: { id: true, fingerprint: true },
  });
  const ids = new Set(known.map((t) => t.id));
  const prints = new Set(known.map((t) => t.fingerprint));
  return manifest.tracks.filter(
    (t) => !ids.has(t.id) && !(t.fingerprint && prints.has(t.fingerprint)),
  );
}

async function newByName<T extends { nameKey: string }>(
  rows: T[],
  find: (keys: string[]) => Promise<{ nameKey: string }[]>,
) {
  const known = new Set((await find(rows.map((row) => row.nameKey))).map((row) => row.nameKey));
  return rows.filter((row) => !known.has(row.nameKey));
}

export async function planPackage(manifest: PackageManifest): Promise<PackagePlan> {
  const tracks = await newTracks(manifest);
  const artists = await newByName(manifest.artists, (keys) =>
    prisma.artist.findMany({ where: { nameKey: { in: keys } }, select: { nameKey: true } }),
  );
  const categories = await newByName(manifest.categories, (keys) =>
    prisma.category.findMany({ where: { nameKey: { in: keys } }, select: { nameKey: true } }),
  );
  const missing: string[] = [];
  for (const file of manifest.files)
    if (!(await s3.file(file.key).exists())) missing.push(file.key);
  const images = await prisma.image.findMany({
    where: { key: { in: manifest.images.map((image) => image.key) } },
    select: { key: true },
  });
  const knownImages = new Set(images.map((image) => image.key));
  const bytes =
    tracks.reduce((sum, track) => sum + Number(track.storedBytes), 0) +
    manifest.images.reduce((sum, i) => sum + (knownImages.has(i.key) ? 0 : Number(i.bytes)), 0);
  return {
    tracks: tracks.length,
    skippedTracks: manifest.tracks.length - tracks.length,
    artists: artists.length,
    categories: categories.length,
    bytes,
    missing,
  };
}

/**
 * Adds the package's catalogue in one transaction: all of it or nothing. Artists, categories and
 * genres already here (same name, or the IA category) are reused, and keep their own picture
 * unless they have none. New rows keep their ids, which the stored files' names repeat.
 */
export async function applyPackage(
  manifest: PackageManifest,
  actorId: string,
): Promise<PackageResult> {
  const tracks = await newTracks(manifest);
  return prisma.$transaction(
    async (tx) => {
      const images = new Map(manifest.images.map((image) => [image.id, image]));
      const usedImages = new Set<string>();
      // Pictures are created when a row takes them, once each: the cover columns are unique.
      // One that already exists here stays with whatever uses it.
      const picture = async (id: string | null) => {
        const image = id ? images.get(id) : undefined;
        if (!image || usedImages.has(image.id)) return null;
        usedImages.add(image.id);
        if (await tx.image.findUnique({ where: { key: image.key }, select: { id: true } }))
          return null;
        return (await tx.image.create({ data: image })).id;
      };

      const artistIds = new Map<string, string>();
      let artists = 0;
      for (const { id, photoId, ...artist } of manifest.artists) {
        const found = await tx.artist.findUnique({ where: { nameKey: artist.nameKey } });
        if (found) {
          artistIds.set(id, found.id);
          if (!found.photoId && photoId) {
            await tx.artist.update({
              where: { id: found.id },
              data: { photoId: await picture(photoId) },
            });
          }
          continue;
        }
        const created = await tx.artist.create({
          data: { ...artist, id, photoId: await picture(photoId) },
        });
        artistIds.set(id, created.id);
        artists += 1;
      }

      const categoryIds = new Map<string, string>();
      let categories = 0;
      for (const { id, coverId, ...category } of manifest.categories) {
        const found = await tx.category.findFirst({
          where: category.key
            ? { OR: [{ key: category.key }, { nameKey: category.nameKey }] }
            : { nameKey: category.nameKey },
        });
        if (found) {
          categoryIds.set(id, found.id);
          if (!found.coverId && coverId) {
            await tx.category.update({
              where: { id: found.id },
              data: { coverId: await picture(coverId) },
            });
          }
          continue;
        }
        const sourceTaken =
          category.sourceUrl !== null &&
          (await tx.category.count({ where: { sourceUrl: category.sourceUrl } })) > 0;
        const created = await tx.category.create({
          data: {
            ...category,
            id,
            sourceUrl: sourceTaken ? null : category.sourceUrl,
            coverId: await picture(coverId),
          },
        });
        categoryIds.set(id, created.id);
        categories += 1;
      }

      const genreIds = new Map<string, string>();
      for (const { id, coverId, ...genre } of manifest.genres) {
        const found = await tx.genre.findUnique({ where: { nameKey: genre.nameKey } });
        if (found) {
          genreIds.set(id, found.id);
          if (!found.coverId && coverId) {
            await tx.genre.update({
              where: { id: found.id },
              data: { coverId: await picture(coverId) },
            });
          }
          continue;
        }
        const created = await tx.genre.create({
          data: { ...genre, id, coverId: await picture(coverId) },
        });
        genreIds.set(id, created.id);
      }

      for (const { categoryIds: links, coverId, artistId, genreId, tags, ...track } of tracks) {
        await tx.track.create({
          data: {
            ...track,
            tags: tags ?? undefined,
            status: "READY",
            progress: 100,
            createdById: actorId,
            coverId: await picture(coverId),
            artistId: artistId ? (artistIds.get(artistId) ?? null) : null,
            genreId: genreId ? (genreIds.get(genreId) ?? null) : null,
            categories: {
              connect: links.flatMap((link) => {
                const mapped = categoryIds.get(link);
                return mapped ? [{ id: mapped }] : [];
              }),
            },
          },
        });
      }
      return {
        tracks: tracks.length,
        skippedTracks: manifest.tracks.length - tracks.length,
        artists,
        categories,
      };
    },
    { timeout: 120_000 },
  );
}
