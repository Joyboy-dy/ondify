import { Elysia } from "elysia";
import { statfs } from "node:fs/promises";
import { GIB, quotaSchema, type StorageInfo } from "@ondify/shared";
import { prisma } from "../db";
import { storageBackend } from "../storage";
import { getUsage } from "../tracks";
import { adminGuard } from "./guard";

/** Free space of the disk the API runs on; in a container, the server's disk. */
async function serverFreeBytes(): Promise<number | null> {
  try {
    const stats = await statfs("/");
    return stats.bavail * stats.bsize;
  } catch {
    return null;
  }
}

/** Admin · Stockage: the super admin only. */
export const storageRoutes = new Elysia({ prefix: "/admin/storage" })
  .use(adminGuard)
  .onBeforeHandle(({ actor, status }) => {
    if (actor.role !== "superadmin") {
      return status(403, { message: "Le stockage est réservé au propriétaire." });
    }
  })

  .get("/", async (): Promise<StorageInfo> => {
    const [usage, ready, free] = await Promise.all([
      getUsage(),
      prisma.track.aggregate({
        where: { status: "READY" },
        _count: true,
        _avg: { storedBytes: true },
      }),
      serverFreeBytes(),
    ]);
    const average = ready._avg.storedBytes;
    return {
      ...usage,
      trackCount: ready._count,
      averageTrackBytes: average === null ? null : Math.round(Number(average)),
      serverFreeBytes: free,
      backend: storageBackend(),
    };
  })

  .put("/quota", async ({ body, status }) => {
    const parsed = quotaSchema.safeParse(body);
    if (!parsed.success) {
      return status(400, { message: "Choisis un quota entier, d'au moins 1 Go." });
    }
    const quotaBytes = BigInt(parsed.data.quotaGib) * BigInt(GIB);
    await prisma.appSettings.upsert({
      where: { id: 1 },
      create: { id: 1, quotaBytes },
      update: { quotaBytes },
    });
    return getUsage();
  });
