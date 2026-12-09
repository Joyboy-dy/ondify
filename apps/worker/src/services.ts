import { S3Client } from "bun";
import { createPrismaClient } from "@ondify/db";
import { env } from "./env";

export const prisma = createPrismaClient(env.DATABASE_URL);

/** Same bucket as the API: RustFS on the server, or Cloudflare R2. */
export const s3 = new S3Client({
  endpoint: env.S3_ENDPOINT,
  region: env.S3_REGION,
  bucket: env.S3_BUCKET,
  accessKeyId: env.S3_ACCESS_KEY_ID,
  secretAccessKey: env.S3_SECRET_ACCESS_KEY,
});

/** Where the API leaves the original of an import (apps/api/src/storage.ts). */
export const incomingKey = (trackId: string) => `incoming/${trackId}`;
