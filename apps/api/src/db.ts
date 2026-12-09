import { createPrismaClient } from "@ondify/db";
import { getEnv } from "./env";

/** The API's single database client. */
export const prisma = createPrismaClient(getEnv().DATABASE_URL);
