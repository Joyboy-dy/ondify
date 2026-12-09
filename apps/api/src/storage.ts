import { S3Client } from "bun";
import { createHash, createHmac } from "node:crypto";
import type { StorageBackend } from "@ondify/shared";
import { getEnv } from "./env";

const env = getEnv();

/** The bucket holding every file of the app: RustFS on the server, or Cloudflare R2. */
export const s3 = new S3Client({
  endpoint: env.S3_ENDPOINT,
  region: env.S3_REGION,
  bucket: env.S3_BUCKET,
  accessKeyId: env.S3_ACCESS_KEY_ID,
  secretAccessKey: env.S3_SECRET_ACCESS_KEY,
});

/** Where the original of an import waits for the worker. */
export const incomingKey = (trackId: string) => `incoming/${trackId}`;

export function storageBackend(endpoint = env.S3_ENDPOINT): StorageBackend {
  const host = new URL(endpoint).hostname;
  if (host.endsWith(".r2.cloudflarestorage.com")) return "r2";
  if (host === "localhost" || host === "127.0.0.1" || !host.includes(".")) return "rustfs";
  return "other";
}

const sha256 = (data: string) => createHash("sha256").update(data).digest("hex");
const hmac = (key: string | Buffer, data: string) =>
  createHmac("sha256", key).update(data).digest();

/**
 * Bun's S3 client cannot create a bucket, so this signs the one S3 call itself
 * (AWS Signature V4, PUT /<bucket> with an empty body).
 */
export function signedCreateBucket(now = new Date()): Request {
  const url = new URL(`${env.S3_ENDPOINT.replace(/\/$/, "")}/${env.S3_BUCKET}`);
  const amzDate = now
    .toISOString()
    .replace(/[-:]/g, "")
    .replace(/\.\d{3}/, "");
  const day = amzDate.slice(0, 8);
  const payloadHash = sha256("");
  const signedHeaders = "host;x-amz-content-sha256;x-amz-date";
  const canonical = [
    "PUT",
    url.pathname,
    "",
    `host:${url.host}\nx-amz-content-sha256:${payloadHash}\nx-amz-date:${amzDate}\n`,
    signedHeaders,
    payloadHash,
  ].join("\n");
  const scope = `${day}/${env.S3_REGION}/s3/aws4_request`;
  const toSign = ["AWS4-HMAC-SHA256", amzDate, scope, sha256(canonical)].join("\n");
  let key: string | Buffer = `AWS4${env.S3_SECRET_ACCESS_KEY}`;
  for (const part of [day, env.S3_REGION, "s3", "aws4_request"]) key = hmac(key, part);
  const signature = hmac(key, toSign).toString("hex");
  return new Request(url.href, {
    method: "PUT",
    headers: {
      "x-amz-date": amzDate,
      "x-amz-content-sha256": payloadHash,
      authorization: `AWS4-HMAC-SHA256 Credential=${env.S3_ACCESS_KEY_ID}/${scope}, SignedHeaders=${signedHeaders}, Signature=${signature}`,
    },
  });
}

/** Creates the bucket on first start; an existing bucket is left alone. */
export async function ensureBucket(): Promise<void> {
  try {
    await s3.list({ maxKeys: 1 });
    return;
  } catch (error) {
    if ((error as { code?: string }).code !== "NoSuchBucket") throw error;
  }
  const response = await fetch(signedCreateBucket());
  if (!response.ok) {
    throw new Error(`Could not create bucket ${env.S3_BUCKET}: ${await response.text()}`);
  }
  console.info(`Bucket ${env.S3_BUCKET} created.`);
}
