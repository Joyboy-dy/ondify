/**
 * Writes the whole catalogue into one « paquet Ondify », for the admin space of another server
 * to import (Admin · Paquets). Run: `bun run package:export` in apps/api. Accounts, playlists,
 * likes and import history stay behind: they belong to the people of this server.
 */
import { fileURLToPath } from "node:url";
import { PACKAGE_EXTENSION, formatBytes, packageHeader, type PackageFile } from "@ondify/shared";
import { prisma } from "./db";
import { s3 } from "./storage";

const day = new Date().toISOString().slice(0, 10);
// At the repository's root by default, where .gitignore keeps it out of git.
const out =
  process.argv[2] ??
  fileURLToPath(new URL(`../../../ondify-catalogue-${day}${PACKAGE_EXTENSION}`, import.meta.url));

const tracks = await prisma.track.findMany({
  where: { status: "READY", audioKey: { not: null } },
  include: { categories: { select: { id: true } } },
  orderBy: { createdAt: "asc" },
});
const artists = await prisma.artist.findMany({ orderBy: { createdAt: "asc" } });
const categories = await prisma.category.findMany({ orderBy: { createdAt: "asc" } });
const genres = await prisma.genre.findMany({ orderBy: { position: "asc" } });

// Playlist covers belong to listeners: only the pictures the catalogue points at travel.
const imageIds = new Set(
  [...tracks, ...categories, ...genres]
    .map((row) => row.coverId)
    .concat(artists.map((artist) => artist.photoId))
    .filter((value): value is string => value !== null),
);
const images = await prisma.image.findMany({ where: { id: { in: [...imageIds] } } });

const files: PackageFile[] = [];
let offset = 0;
for (const key of [
  ...tracks.map((track) => track.audioKey as string),
  ...images.map((i) => i.key),
]) {
  const { size } = await s3.file(key).stat();
  files.push({ key, offset, size });
  offset += size;
}

const manifest = {
  format: 1,
  createdAt: new Date(),
  images,
  artists: artists.map(({ searchKey: _search, updatedAt: _updated, ...artist }) => artist),
  categories,
  genres,
  tracks: tracks.map(
    ({
      categories: links,
      searchKey: _search,
      status: _status,
      progress: _progress,
      error: _error,
      createdById: _by,
      updatedAt: _updated,
      ...track
    }) => ({
      ...track,
      categoryIds: links.map((link) => link.id),
    }),
  ),
  files,
};
const json = JSON.stringify(manifest, (_key, value: unknown) =>
  typeof value === "bigint" ? value.toString() : value,
);

const writer = Bun.file(out).writer();
writer.write(packageHeader(json));
for (const file of files) {
  writer.write(await s3.file(file.key).bytes());
  await writer.flush();
}
await writer.end();
await prisma.$disconnect();

console.info(
  `${tracks.length} morceaux, ${artists.length} artistes, ${categories.length} catégories, ` +
    `${images.length} images : ${formatBytes(offset)} dans ${out}`,
);
