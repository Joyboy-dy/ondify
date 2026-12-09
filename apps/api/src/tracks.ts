import { AI_CATEGORY_KEY, type ImportRow, type Usage } from "@ondify/shared";
import type { Track } from "@ondify/db";
import { prisma } from "./db";
import { deleteImage } from "./images";
import { incomingKey, s3 } from "./storage";
import { getUsage } from "./usage";

/**
 * Creates the track of an upload and reserves its size in the quota, or returns the usage
 * when it does not fit. A database lock makes reservations take turns, so two uploads can
 * never both take the last free space.
 */
export async function reserveTrack(
  data: Pick<Track, "title" | "originalName" | "sourceFormat" | "createdById">,
  size: number,
): Promise<{ track: Track } | { usage: Usage }> {
  return prisma.$transaction(async (tx) => {
    await tx.$queryRaw`select 1 as locked from pg_advisory_xact_lock(hashtext('ondify:quota'))`;
    const usage = await getUsage(tx);
    if (usage.usedBytes + size > usage.quotaBytes) return { usage };
    const bytes = BigInt(size);
    return {
      track: await tx.track.create({ data: { ...data, sourceBytes: bytes, storedBytes: bytes } }),
    };
  });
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

/** Deletes a track and every file it holds in storage, its cover included. */
export async function removeTrack(track: Track): Promise<void> {
  const keys = [incomingKey(track.id), track.audioKey].filter((key): key is string => key !== null);
  await Promise.all(keys.map((key) => s3.delete(key).catch(() => undefined)));
  await prisma.track.delete({ where: { id: track.id } }).catch(() => undefined);
  if (track.coverId) {
    await deleteImage(await prisma.image.findUnique({ where: { id: track.coverId } }));
  }
}

/** Reads what Admin · Importer needs: whether the track sits in the IA category. */
export const withAiFlag = {
  categories: { where: { key: AI_CATEGORY_KEY }, select: { id: true } },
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

export function toImportRow(track: Track & { categories: { id: string }[] }): ImportRow {
  return {
    id: track.id,
    originalName: track.originalName,
    title: track.title,
    status: track.status,
    sourceFormat: track.sourceFormat,
    sourceBytes: Number(track.sourceBytes),
    audioFormat: track.audioFormat,
    audioBytes: track.audioBytes === null ? null : Number(track.audioBytes),
    progress: track.progress,
    error: track.error,
    isAi: track.categories.length > 0,
    createdAt: track.createdAt.toISOString(),
  };
}
