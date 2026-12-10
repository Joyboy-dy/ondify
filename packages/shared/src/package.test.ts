import { describe, expect, test } from "bun:test";
import {
  packageHeader,
  packageKeySchema,
  packageManifestSchema,
  readPackageStart,
} from "./package";

describe("paquet Ondify", () => {
  test("the header gives back the manifest, accents included", () => {
    const manifest = JSON.stringify({ title: "Été" });
    const bytes = packageHeader(manifest);
    const start = readPackageStart(bytes.slice(0, 64)) ?? { start: 0, length: 0 };
    const read = new TextDecoder().decode(bytes.slice(start.start, start.start + start.length));
    expect(read).toBe(manifest);
  });

  test("any other file is not a package", () => {
    expect(readPackageStart(new TextEncoder().encode("ID3\u0004 not a package"))).toBeNull();
    expect(readPackageStart(new TextEncoder().encode("ONDIFY-PAQUET 1\nabc\n"))).toBeNull();
  });

  test("files can only land in the catalogue's folders", () => {
    expect(packageKeySchema.safeParse("audio/abc.m4a").success).toBe(true);
    expect(packageKeySchema.safeParse("incoming/abc").success).toBe(false);
    expect(packageKeySchema.safeParse("images/../secret").success).toBe(false);
  });

  test("the manifest turns sizes back into bigints and dates", () => {
    const parsed = packageManifestSchema.parse({
      format: 1,
      createdAt: "2026-12-10T10:00:00.000Z",
      images: [
        {
          id: "img1",
          key: "covers/t1.jpg",
          contentType: "image/jpeg",
          bytes: "1200",
          source: "EMBEDDED",
          createdAt: "2026-12-10T10:00:00.000Z",
        },
      ],
      artists: [],
      categories: [],
      genres: [],
      tracks: [],
      files: [{ key: "covers/t1.jpg", offset: 0, size: 1200 }],
    });
    expect(parsed.images[0]?.bytes).toBe(1200n);
    expect(parsed.images[0]?.sourceUrl).toBeNull();
  });
});
