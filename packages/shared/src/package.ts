import { z } from "zod";

/**
 * A « paquet Ondify » (.ondify) carries the catalogue from one server to another: the rows the
 * admin space created (tracks, artists, categories, genres, pictures) and their files. Layout:
 * the magic line, the manifest's length in bytes and a newline, the manifest (JSON), then every
 * file one after the other. `files[].offset` counts from the first byte after the manifest.
 */
export const PACKAGE_EXTENSION = ".ondify";
export const PACKAGE_MAGIC = "ONDIFY-PAQUET 1\n";

/** The bytes before the files: magic, length line, manifest. */
export function packageHeader(manifestJson: string): Uint8Array {
  const manifest = new TextEncoder().encode(manifestJson);
  const head = new TextEncoder().encode(`${PACKAGE_MAGIC}${manifest.byteLength}\n`);
  const out = new Uint8Array(head.byteLength + manifest.byteLength);
  out.set(head);
  out.set(manifest, head.byteLength);
  return out;
}

/** Where the manifest sits, read from the first bytes of a package; null when it is not one. */
export function readPackageStart(firstBytes: Uint8Array): { start: number; length: number } | null {
  const text = new TextDecoder().decode(firstBytes);
  if (!text.startsWith(PACKAGE_MAGIC)) return null;
  const end = text.indexOf("\n", PACKAGE_MAGIC.length);
  const digits = text.slice(PACKAGE_MAGIC.length, end);
  if (end < 0 || !/^\d{1,9}$/.test(digits)) return null;
  // The magic and the digits are ASCII: characters and bytes agree up to here.
  return { start: end + 1, length: Number(digits) };
}

/** Only the places the app stores catalogue files in: nothing else can be written. */
export const packageKeySchema = z.string().regex(/^(audio|covers|images)\/[A-Za-z0-9._-]{1,200}$/);
const id = z.string().regex(/^[A-Za-z0-9_-]{1,64}$/);
const text = z.string().max(500);
const optional = <T extends z.ZodType>(schema: T) => schema.nullish().transform((v) => v ?? null);
const bytes = z.coerce.bigint().nonnegative();
const date = z.coerce.date();

const imageSchema = z.object({
  id,
  key: packageKeySchema,
  contentType: z.string().regex(/^image\/[a-z+.-]+$/),
  bytes,
  source: z.enum(["EMBEDDED", "MUSICBRAINZ", "WIKIMEDIA", "MANUAL", "DEEZER", "SPOTIFY"]),
  sourceUrl: optional(z.string().max(2000)),
  author: optional(text),
  license: optional(text),
  createdAt: date,
});

const artistSchema = z.object({
  id,
  name: text,
  nameKey: text,
  bio: optional(z.string().max(20_000)),
  links: z.array(z.string().max(2000)).max(50),
  photoId: optional(id),
  createdAt: date,
});

const categorySchema = z.object({
  id,
  name: text,
  nameKey: text,
  key: optional(text),
  coverId: optional(id),
  sourceUrl: optional(z.string().max(2000)),
  createdAt: date,
});

const genreSchema = z.object({
  id,
  name: text,
  nameKey: text,
  position: z.number().int(),
  coverId: optional(id),
  createdAt: date,
});

const trackSchema = z.object({
  id,
  title: text,
  originalName: text,
  sourceFormat: z.string().max(20),
  sourceBytes: bytes,
  fingerprint: optional(z.string().regex(/^[a-f0-9]{64}$/)),
  audioKey: packageKeySchema,
  audioFormat: optional(z.string().max(20)),
  audioBytes: bytes.nullish().transform((v) => v ?? null),
  storedBytes: bytes,
  durationMs: optional(z.number().int().nonnegative()),
  tags: z
    .json()
    .nullish()
    .transform((v) => v ?? null),
  sourceUrl: optional(z.string().max(2000)),
  sourceItem: optional(z.number().int()),
  coverId: optional(id),
  artistId: optional(id),
  genreId: optional(id),
  categoryIds: z.array(id).max(500),
  license: optional(text),
  publishedAt: optional(date),
  lyrics: optional(z.string().max(200_000)),
  lyricsDoubts: z.array(z.number().int()).max(5000),
  lyricsAlign: optional(z.enum(["PENDING", "DONE", "FAILED"])),
  createdAt: date,
});

export const packageManifestSchema = z.object({
  format: z.literal(1),
  createdAt: date,
  images: z.array(imageSchema).max(100_000),
  artists: z.array(artistSchema).max(100_000),
  categories: z.array(categorySchema).max(100_000),
  genres: z.array(genreSchema).max(100_000),
  tracks: z.array(trackSchema).max(100_000),
  files: z
    .array(
      z.object({
        key: packageKeySchema,
        offset: z.number().int().nonnegative(),
        size: z.number().int().nonnegative(),
      }),
    )
    .max(200_000),
});

export type PackageManifest = z.infer<typeof packageManifestSchema>;
export type PackageFile = PackageManifest["files"][number];

/** What importing a package would add, and the files storage still lacks. */
export type PackagePlan = {
  tracks: number;
  skippedTracks: number;
  artists: number;
  categories: number;
  bytes: number;
  missing: string[];
};

export type PackageResult = {
  tracks: number;
  skippedTracks: number;
  artists: number;
  categories: number;
};
