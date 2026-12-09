import "./test-env";
import { describe, expect, spyOn, test } from "bun:test";

const { coversFromRecordings, phrase, photosFrom, picturesOf, plainText } =
  await import("./lookup");
const { ImageError, fetchAllowedImage, imageTypeOf, isAllowedImageHost } = await import("./images");
const { sheetCategories } = await import("./categories");

describe("cover proposals from MusicBrainz", () => {
  test("one per release group, labelled with album, artist and year", () => {
    const proposals = coversFromRecordings({
      recordings: [
        {
          "artist-credit": [{ name: "Nina" }],
          releases: [
            { date: "2019-03-01", "release-group": { id: "rg1", title: "Nuits" } },
            { date: "2021", "release-group": { id: "rg1", title: "Nuits (réédition)" } },
            { "release-group": { id: "rg2", title: "Single" } },
            { date: "2020" },
          ],
        },
      ],
    });
    expect(proposals.map((p) => p.label)).toEqual(["Nuits · Nina · 2019", "Single · Nina"]);
    expect(proposals[0]?.fullUrl).toBe("https://coverartarchive.org/release-group/rg1/front-500");
  });

  test("a title with quotes stays one phrase", () => {
    expect(phrase('Il a dit "non"')).toBe('"Il a dit \\"non\\""');
  });
});

describe("artist photos from Wikidata and Commons", () => {
  test("keeps Wikidata's order, skips people without a picture, cleans the author", () => {
    const pictures = picturesOf({
      entities: {
        Q1: { claims: { P18: [{ mainsnak: { datavalue: { value: "Nina_live.jpg" } } }] } },
        Q2: { claims: {} },
      },
    });
    expect(pictures.get("Q1")).toBe("File:Nina live.jpg");
    const proposals = photosFrom(
      {
        search: [
          { id: "Q2", label: "Autre" },
          { id: "Q1", label: "Nina", description: "chanteuse" },
        ],
      },
      pictures,
      {
        query: {
          pages: {
            "12": {
              title: "File:Nina live.jpg",
              imageinfo: [
                {
                  thumburl: "https://upload.wikimedia.org/thumb/nina.jpg",
                  descriptionurl: "https://commons.wikimedia.org/wiki/File:Nina_live.jpg",
                  extmetadata: {
                    Artist: {
                      value: '<a href="//commons.wikimedia.org/wiki/User:Jo">Jo &amp; Lu</a>',
                    },
                    LicenseShortName: { value: "CC BY-SA 4.0" },
                  },
                },
              ],
            },
          },
        },
      },
    );
    expect(proposals).toHaveLength(1);
    expect(proposals[0]).toMatchObject({
      label: "Nina · chanteuse",
      author: "Jo & Lu",
      license: "CC BY-SA 4.0",
    });
  });

  test("plainText drops tags and decodes entities", () => {
    expect(plainText("<span>A&#039;B</span>\n  C")).toBe("A'B C");
  });
});

describe("copied pictures", () => {
  test("only JPEG, PNG and WebP, read from their first bytes", () => {
    expect(imageTypeOf(new Uint8Array([0xff, 0xd8, 0xff, 0xe0]))?.contentType).toBe("image/jpeg");
    expect(imageTypeOf(new Uint8Array([0x89, 0x50, 0x4e, 0x47]))?.extension).toBe("png");
    const webp = new TextEncoder().encode("RIFF\0\0\0\0WEBPVP8 ");
    expect(imageTypeOf(webp)?.contentType).toBe("image/webp");
    expect(imageTypeOf(new TextEncoder().encode("<svg xmlns="))).toBeNull();
  });

  test("only from the Cover Art Archive, the Internet Archive, Commons and Deezer, over https", () => {
    const allowed = (url: string) => isAllowedImageHost(new URL(url));
    expect(allowed("https://coverartarchive.org/release-group/x/front-500")).toBe(true);
    expect(allowed("https://ia800.us.archive.org/1/items/x.jpg")).toBe(true);
    expect(allowed("https://upload.wikimedia.org/a.jpg")).toBe(true);
    expect(allowed("https://thumb.wikimedia.org/wikipedia/commons/thumb/a.jpg")).toBe(true);
    expect(allowed("https://commons.wikimedia.org/wiki/File:a.jpg")).toBe(false);
    expect(allowed("http://upload.wikimedia.org/a.jpg")).toBe(false);
    expect(allowed("https://evilarchive.org/a.jpg")).toBe(false);
    expect(allowed("https://cdn-images.dzcdn.net/images/artist/x/1000x1000.jpg")).toBe(true);
    expect(allowed("https://evildzcdn.net/a.jpg")).toBe(false);
    expect(allowed("https://169.254.169.254/latest")).toBe(false);
  });

  test("a redirect to another host is refused before it is followed", async () => {
    const fetchSpy = spyOn(globalThis, "fetch").mockResolvedValue(
      new Response(null, { status: 302, headers: { location: "https://169.254.169.254/latest" } }),
    );
    try {
      const copy = fetchAllowedImage(
        "https://coverartarchive.org/release-group/x/front-500",
        "test",
      );
      await expect(copy).rejects.toBeInstanceOf(ImageError);
      expect(fetchSpy).toHaveBeenCalledTimes(1);
    } finally {
      fetchSpy.mockRestore();
    }
  });
});

describe("IA category on a sheet", () => {
  test("follows the switch, whatever the list says", () => {
    expect(sheetCategories(["calme", "ai", "calme"], false, "ai")).toEqual(["calme"]);
    expect(sheetCategories(["calme"], true, "ai")).toEqual(["calme", "ai"]);
  });
});
