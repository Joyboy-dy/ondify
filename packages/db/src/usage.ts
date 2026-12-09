import type { Prisma, PrismaClient } from "./generated/prisma/client";

const DEFAULT_QUOTA = 10n * 1024n ** 3n;

/** Same shape as `Usage` in @ondify/shared, which this package does not depend on. */
export type Room = { usedBytes: number; quotaBytes: number };

/** Room taken by the tracks' audio and by the pictures, and the quota the owner set. */
export async function getUsage(
  db: Pick<PrismaClient, "track" | "image" | "appSettings">,
): Promise<Room> {
  const [tracks, images, settings] = await Promise.all([
    db.track.aggregate({ _sum: { storedBytes: true } }),
    db.image.aggregate({ _sum: { bytes: true } }),
    db.appSettings.findUnique({ where: { id: 1 } }),
  ]);
  return {
    usedBytes: Number((tracks._sum.storedBytes ?? 0n) + (images._sum.bytes ?? 0n)),
    quotaBytes: Number(settings?.quotaBytes ?? DEFAULT_QUOTA),
  };
}

/**
 * Runs `take` once `bytes` more fit in the quota, or returns the usage when they do not.
 * A database lock makes reservations take turns (the API's uploads and the worker's link
 * imports alike), so two imports can never both take the last free space.
 */
export async function reserveRoom<T>(
  prisma: PrismaClient,
  bytes: number,
  take: (tx: Prisma.TransactionClient) => Promise<T>,
): Promise<{ taken: T } | { usage: Room }> {
  return prisma.$transaction(async (tx) => {
    await tx.$queryRaw`select 1 as locked from pg_advisory_xact_lock(hashtext('ondify:quota'))`;
    const usage = await getUsage(tx);
    if (usage.usedBytes + bytes > usage.quotaBytes) return { usage };
    return { taken: await take(tx) };
  });
}
