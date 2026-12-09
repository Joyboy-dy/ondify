import { getUsage as readUsage } from "@ondify/db";
import type { Usage } from "@ondify/shared";
import { prisma } from "./db";

/** Room taken by the tracks' audio and by the pictures, and the quota the owner set. */
export const getUsage = (db: Parameters<typeof readUsage>[0] = prisma): Promise<Usage> =>
  readUsage(db);
