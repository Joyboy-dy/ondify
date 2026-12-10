import { AI_CATEGORY_KEY, type ImportRow, type Usage } from "@ondify/shared";
import { reserveRoom, type Image, type Track } from "@ondify/db";
import { isMissing, prisma } from "./db";
import { deleteImage, imageView } from "./images";
import { incomingKey, s3 } from "./storage";

/** Creates the track of an upload and reserves its size in the quota, or returns the usage
 *  when it does not fit. */
export async function reserveTrack(
  data: Pick<Track, "title" | "originalName" | "sourceFormat" | "createdById">,
  size: number,
): Promise<{ track: Track } | { usage: Usage }> {
  const bytes = BigInt(size);
  const reserved = await reserveRoom(prisma, size, (tx) =>
    tx.track.create({ data: { ...data, sourceBytes: bytes, storedBytes: bytes } }),
  );
  return "taken" in reserved ? { track: reserved.taken } : reserved;
}

/**
 * Streams an upload into storage while hashing it. Throws when the stream breaks or carries
 * more than announced; the caller then removes the partial file.
 */
export async function storeUpload(
  body: ReadableStream<Uint8Array>,
  key: string,
  announced: number,
): Promise<{ bytes: number; fingerprint: string }> {
  const hasher = new Bun.CryptoHasher("sha256");
  const writer = s3.file(key).writer({ partSize: 8 * 1024 * 1024 });
  // Bun 1.3 sometimes throws "undefined is not a function" in `for await` over a request body
  // (seen on uploads of a few megabytes): the reader is read by hand instead.
  const reader = body.getReader();
  let bytes = 0;
  try {
    for (let read = await reader.read(); !read.done; read = await reader.read()) {
      bytes += read.value.byteLength;
      if (bytes > announced) throw new Error("The upload is larger than announced.");
      hasher.update(read.value);
      await writer.write(read.value);
    }
  } catch (error) {
    await reader.cancel();
    throw error;
  } finally {
    await writer.end();
  }
  return { bytes, fingerprint: hasher.digest("hex") };
}

/**
 * Deletes a track and every file it holds in storage, its cover included. A storage that fails
 * throws before the track goes: it stays listed to be removed again, and no file is left that
 * nothing names. (Deleting a file that is not there is not a failure.)
 */
export async function removeTrack(track: Track): Promise<void> {
  const keys = [incomingKey(track.id), track.audioKey].filter((key): key is string => key !== null);
  await Promise.all(keys.map((key) => s3.delete(key)));
  // Removed by someone else meanwhile: nothing left to do.
  await prisma.track.delete({ where: { id: track.id } }).catch((error: unknown) => {
    if (!isMissing(error)) throw error;
  });
  if (track.coverId) {
    await deleteImage(await prisma.image.findUnique({ where: { id: track.coverId } }));
  }
}

/** What an import row reads besides the track: whether it is AI, and its cover. */
export const forImportRow = {
  categories: { where: { key: AI_CATEGORY_KEY }, select: { id: true } },
  cover: true,
} as const;

/**
 * An upload streams through the API process: one still marked as uploading when the API
 * starts was cut off, and would hold its place in the quota forever.
 * shortcut: assumes a single API process; with replicas, only drop uploads older than the longest one.
 */
export async function dropInterruptedUploads(): Promise<void> {
  const cut = await prisma.track.findMany({ where: { status: "UPLOADING" } });
  for (const track of cut) await removeTrack(track);
}

export function toImportRow(
  track: Track & { categories: { id: string }[]; cover: Image | null },
  retryAt: Date | null = null,
): ImportRow {
  return {
    id: track.id,
    originalName: track.originalName,
    title: track.title,
    cover: imageView(track.cover),
    status: track.status,
    sourceFormat: track.sourceFormat,
    sourceBytes: Number(track.sourceBytes),
    audioFormat: track.audioFormat,
    audioBytes: track.audioBytes === null ? null : Number(track.audioBytes),
    progress: track.progress,
    error: track.error,
    isAi: track.categories.length > 0,
    sourceUrl: track.sourceUrl,
    retryAt: retryAt?.toISOString() ?? null,
    createdAt: track.createdAt.toISOString(),
  };
}
