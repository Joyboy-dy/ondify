import { createPrismaClient } from "@ondify/db";
import { getEnv } from "./env";

/** The API's single database client. */
export const prisma = createPrismaClient(getEnv().DATABASE_URL);

const codeOf = (error: unknown) => (error as { code?: string }).code;
/** A unique column already holds this value (Prisma P2002). */
export const isTaken = (error: unknown) => codeOf(error) === "P2002";
/** The row to change is gone (Prisma P2025). */
export const isMissing = (error: unknown) => codeOf(error) === "P2025";
