import { PACKAGE_EXTENSION, packageHeader, type PackageFile } from "@ondify/shared";
import { prisma } from "./db";
import { s3 } from "./storage";

/**
 * The whole catalogue as one « paquet Ondify », streamed: no file is held whole in memory.
 * Accounts, playlists, likes and import history stay behind: they belong to this server's people.
 */
export async function catalogPackage() {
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
  for (const key of [...tracks.map((t) => t.audioKey as string), ...images.map((i) => i.key)]) {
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
      }) => ({ ...track, categoryIds: links.map((link) => link.id) }),
    ),
    files,
  };
  const header = packageHeader(
    JSON.stringify(manifest, (_key, value: unknown) =>
      typeof value === "bigint" ? value.toString() : value,
    ),
  );

  async function* parts() {
    yield header;
    for (const file of files) {
      const reader = s3.file(file.key).stream().getReader();
      for (let read = await reader.read(); !read.done; read = await reader.read()) yield read.value;
    }
  }
  const chunks = parts();
  const stream = new ReadableStream<Uint8Array>({
    async pull(controller) {
      const next = await chunks.next();
      if (next.done) controller.close();
      else controller.enqueue(next.value);
    },
    async cancel() {
      await chunks.return(undefined);
    },
  });

  return {
    stream,
    bytes: header.byteLength + offset,
    name: `ondify-catalogue-${new Date().toISOString().slice(0, 10)}${PACKAGE_EXTENSION}`,
    counts: { tracks: tracks.length, artists: artists.length, images: images.length },
  };
}
