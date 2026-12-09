import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "./generated/prisma/client";

export type * from "./generated/prisma/client";
export { PrismaClient };

/** A Prisma client on the PostgreSQL adapter. */
export function createPrismaClient(databaseUrl: string): PrismaClient {
  return new PrismaClient({ adapter: new PrismaPg({ connectionString: databaseUrl }) });
}
export { getUsage, reserveRoom, type Room } from "./usage";
