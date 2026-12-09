import type { Usage } from "@ondify/shared";
import { prisma } from "./db";

const DEFAULT_QUOTA = 10n * 1024n ** 3n;

/** Room taken by the tracks' audio and by the pictures, and the quota the owner set. */
export async function getUsage(
  db: Pick<typeof prisma, "track" | "image" | "appSettings"> = prisma,
): Promise<Usage> {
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
