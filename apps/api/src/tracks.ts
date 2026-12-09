import type { ImportRow, Usage } from "@ondify/shared";
import type { Track } from "@ondify/db";
import { prisma } from "./db";
import { incomingKey, s3 } from "./storage";

const DEFAULT_QUOTA = 10n * 1024n ** 3n;

export async function getUsage(
  db: Pick<typeof prisma, "track" | "appSettings"> = prisma,
): Promise<Usage> {
  const [sum, settings] = await Promise.all([
    db.track.aggregate({ _sum: { storedBytes: true } }),
    db.appSettings.findUnique({ where: { id: 1 } }),
  ]);
  return {
    usedBytes: Number(sum._sum.storedBytes ?? 0n),
    quotaBytes: Number(settings?.quotaBytes ?? DEFAULT_QUOTA),
  };
}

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
  let bytes = 0;
  try {
    for await (const chunk of body) {
      bytes += chunk.byteLength;
      if (bytes > announced) throw new Error("The upload is larger than announced.");
      hasher.update(chunk);
      await writer.write(chunk);
    }
  } finally {
    await writer.end();
  }
  return { bytes, fingerprint: hasher.digest("hex") };
}

/** Deletes a track and every file it holds in storage. */
export async function removeTrack(track: Track): Promise<void> {
  const keys = [incomingKey(track.id), track.audioKey, track.coverKey].filter(
    (key): key is string => key !== null,
  );
  await Promise.all(keys.map((key) => s3.delete(key).catch(() => undefined)));
  await prisma.track.delete({ where: { id: track.id } }).catch(() => undefined);
}

/**
 * An upload streams through the API process: one still marked as uploading when the API
 * starts was cut off, and would hold its place in the quota forever.
 * shortcut: assumes a single API process; with replicas, only drop uploads older than the longest one.
 */
export async function dropInterruptedUploads(): Promise<void> {
  const cut = await prisma.track.findMany({ where: { status: "UPLOADING" } });
  for (const track of cut) await removeTrack(track);
}

export function toImportRow(track: Track): ImportRow {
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
    isAi: track.isAi,
    createdAt: track.createdAt.toISOString(),
  };
}
