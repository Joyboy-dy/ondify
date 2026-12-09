import type { Image, ImageSource } from "@ondify/db";
import { MAX_IMAGE_BYTES, formatBytes, imageChoiceSchema, type ImageView } from "@ondify/shared";
import { prisma } from "./db";
import { s3 } from "./storage";
import { getUsage } from "./usage";

/** A problem the admin can act on, said in their words. */
export class ImageError extends Error {}

type ImageType = { contentType: string; extension: string };

/** The real type of a picture from its first bytes: a renamed file or an SVG is refused. */
export function imageTypeOf(bytes: Uint8Array): ImageType | null {
  const ascii = (from: number, to: number) => String.fromCharCode(...bytes.subarray(from, to));
  if (bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) {
    return { contentType: "image/jpeg", extension: "jpg" };
  }
  if (ascii(1, 4) === "PNG" && bytes[0] === 0x89) {
    return { contentType: "image/png", extension: "png" };
  }
  if (ascii(0, 4) === "RIFF" && ascii(8, 12) === "WEBP") {
    return { contentType: "image/webp", extension: "webp" };
  }
  return null;
}

/** Reads a body, refusing it as soon as it passes `max` bytes (a stated length can lie). */
export async function readCapped(
  body: ReadableStream<Uint8Array>,
  max = MAX_IMAGE_BYTES,
): Promise<Uint8Array> {
  const chunks: Uint8Array[] = [];
  let size = 0;
  // Read by hand, not with `for await`: see storeUpload in tracks.ts.
  const reader = body.getReader();
  for (let read = await reader.read(); !read.done; read = await reader.read()) {
    size += read.value.byteLength;
    if (size > max) {
      await reader.cancel();
      throw new ImageError(`Cette image dépasse ${formatBytes(max)}.`);
    }
    chunks.push(read.value);
  }
  return Buffer.concat(chunks);
}

/** Wikimedia Commons serves its files and, since late 2026, its thumbnails from these hosts. */
const WIKIMEDIA_HOSTS = new Set(["upload.wikimedia.org", "thumb.wikimedia.org"]);

/** Deezer serves its pictures from its image CDN. */
const isDeezerHost = (host: string) => host === "dzcdn.net" || host.endsWith(".dzcdn.net");

/** Spotify serves playlist covers from these hosts. */
const isSpotifyHost = (host: string) =>
  host === "i.scdn.co" || host === "mosaic.scdn.co" || host.endsWith(".spotifycdn.com");

/** Hosts a picture may be copied from: Cover Art Archive (and the Internet Archive it redirects
 *  to), Wikimedia Commons, Deezer, and Spotify for a pasted playlist's cover. Nothing else is
 *  ever fetched. */
export function isAllowedImageHost(url: URL): boolean {
  const host = url.hostname;
  return (
    url.protocol === "https:" &&
    (host === "coverartarchive.org" ||
      host === "archive.org" ||
      host.endsWith(".archive.org") ||
      WIKIMEDIA_HOSTS.has(host) ||
      isDeezerHost(host) ||
      isSpotifyHost(host))
  );
}

/** Downloads a chosen picture, checking every redirect against the allowed hosts. */
export async function fetchAllowedImage(address: string, userAgent: string): Promise<Uint8Array> {
  let url = new URL(address);
  for (let hop = 0; hop < 5; hop += 1) {
    if (!isAllowedImageHost(url))
      throw new ImageError("Cette image ne vient pas d'une source prévue.");
    const response = await fetch(url, {
      redirect: "manual",
      headers: { "user-agent": userAgent },
      signal: AbortSignal.timeout(20_000),
    });
    const next = response.headers.get("location");
    if (response.status >= 300 && response.status < 400 && next) {
      url = new URL(next, url);
      continue;
    }
    if (!response.ok || !response.body) {
      throw new ImageError("Cette image n'est plus disponible. Choisis-en une autre.");
    }
    return readCapped(response.body);
  }
  throw new ImageError("Cette image n'est plus disponible. Choisis-en une autre.");
}

export type ImageOrigin = {
  source: ImageSource;
  sourceUrl?: string | null;
  author?: string | null;
  license?: string | null;
};

/** Copies a picture into storage, after checking its type and the room left in the quota. */
export async function saveImage(bytes: Uint8Array, origin: ImageOrigin): Promise<Image> {
  const type = imageTypeOf(bytes);
  if (!type) throw new ImageError("Envoie une image JPEG, PNG ou WebP.");
  // shortcut: no quota lock as imports take, so an image sent during an import may pass the
  // quota by MAX_IMAGE_BYTES at most; take the same lock if many admins send at once.
  const usage = await getUsage();
  if (usage.usedBytes + bytes.byteLength > usage.quotaBytes) {
    throw new ImageError("Il n'y a plus de place pour cette image. Agrandis le quota.");
  }
  const id = crypto.randomUUID();
  const key = `images/${id}.${type.extension}`;
  await s3.write(key, bytes, { type: type.contentType });
  return prisma.image.create({
    data: {
      id,
      key,
      contentType: type.contentType,
      bytes: BigInt(bytes.byteLength),
      source: origin.source,
      sourceUrl: origin.sourceUrl ?? null,
      author: origin.author ?? null,
      license: origin.license ?? null,
    },
  });
}

/** Removes a picture that nothing shows anymore: its file, then its row. */
export async function deleteImage(image: Pick<Image, "id" | "key"> | null): Promise<void> {
  if (!image) return;
  await s3.delete(image.key).catch(() => undefined);
  await prisma.image.delete({ where: { id: image.id } }).catch(() => undefined);
}

/** The credit shown under a picture found online; none for a picture from the file or the admin. */
export function creditOf(image: Pick<Image, "source" | "author" | "license">): string | null {
  if (image.source === "MUSICBRAINZ") return "Cover Art Archive";
  if (image.source === "DEEZER") return "Deezer";
  if (image.source === "SPOTIFY") return "Spotify";
  if (image.source !== "WIKIMEDIA") return null;
  return [image.author, image.license, "Wikimedia Commons"].filter(Boolean).join(" · ");
}

export function imageView(
  image: Pick<Image, "id" | "source" | "author" | "license"> | null,
): ImageView | null {
  return image ? { url: `/api/images/${image.id}`, credit: creditOf(image) } : null;
}

/** A proposal the admin chose: copied from its source, with its credit. */
export async function imageFromChoice(body: unknown, userAgent: string): Promise<Image> {
  const choice = imageChoiceSchema.safeParse(body);
  if (!choice.success) throw new ImageError("Cette image ne vient pas d'une source prévue.");
  const { fullUrl, sourceUrl, author, license } = choice.data;
  const bytes = await fetchAllowedImage(fullUrl, userAgent);
  const host = new URL(fullUrl).hostname;
  const source = WIKIMEDIA_HOSTS.has(host)
    ? "WIKIMEDIA"
    : isDeezerHost(host)
      ? "DEEZER"
      : isSpotifyHost(host)
        ? "SPOTIFY"
        : "MUSICBRAINZ";
  return saveImage(bytes, { source, sourceUrl, author, license });
}

/** A picture the admin sent as the raw request body. */
export async function imageFromUpload(request: Request): Promise<Image> {
  if (!request.body) throw new ImageError("Cette image est vide.");
  return saveImage(await readCapped(request.body), { source: "MANUAL" });
}
