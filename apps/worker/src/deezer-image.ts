import { getUsage } from "@ondify/db";
import { MAX_IMAGE_BYTES } from "@ondify/shared";
import { prisma, s3 } from "./services";

export const USER_AGENT = "Ondify/1.0";

/** Asks Deezer's public API (no key): JSON, or null when it does not answer. */
export async function askDeezer<T>(path: string, query: Record<string, string>): Promise<T | null> {
  const found = await fetch(`https://api.deezer.com${path}?${new URLSearchParams(query)}`, {
    // Genres come back named in French ("Musique asiatique"), like the library's.
    headers: { "user-agent": USER_AGENT, accept: "application/json", "accept-language": "fr" },
    signal: AbortSignal.timeout(10_000),
  });
  return found.ok ? ((await found.json()) as T) : null;
}

/**
 * Copies a Deezer picture into storage, credited to `page`: its new image id, or null when the
 * picture is not a JPEG from Deezer's servers, is too large, or would pass the quota.
 */
export async function storeDeezerImage(url: string, page: string): Promise<string | null> {
  const host = new URL(url).hostname;
  if (host !== "dzcdn.net" && !host.endsWith(".dzcdn.net")) return null;
  const picture = await fetch(url, {
    headers: { "user-agent": USER_AGENT },
    redirect: "error",
    signal: AbortSignal.timeout(20_000),
  });
  const bytes = new Uint8Array(await picture.arrayBuffer());
  // Deezer serves JPEG: anything else, or anything larger than an admin may send, is left out.
  const jpeg = bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff;
  if (!picture.ok || !jpeg || bytes.byteLength > MAX_IMAGE_BYTES) return null;
  // shortcut: checked without the quota lock, like the API's saveImage; a picture is small.
  const usage = await getUsage(prisma);
  if (usage.usedBytes + bytes.byteLength > usage.quotaBytes) return null;

  const id = crypto.randomUUID();
  const key = `images/${id}.jpg`;
  await s3.write(key, bytes, { type: "image/jpeg" });
  await prisma.image.create({
    data: {
      id,
      key,
      contentType: "image/jpeg",
      bytes: BigInt(bytes.byteLength),
      source: "DEEZER",
      sourceUrl: page,
    },
  });
  return id;
}

/** Takes back a stored picture nobody ended up using. */
export async function dropImage(id: string): Promise<void> {
  const image = await prisma.image.delete({ where: { id } });
  await s3.delete(image.key);
}
