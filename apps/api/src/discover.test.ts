import "./test-env";
import { describe, expect, spyOn, test } from "bun:test";

const { discover, fromAudius, fromJamendo, licenseName, searchPlatforms } =
  await import("./discover");
const { genreById } = await import("@ondify/shared");

const audiusTrack = (id: string, extra: Record<string, unknown> = {}) => ({
  id,
  title: `Titre ${id}`,
  duration: 149,
  permalink: `/nina/titre-${id}`,
  is_streamable: true,
  is_stream_gated: false,
  access: { stream: true, download: false },
  artwork: { "480x480": `https://node.example/${id}/480x480.jpg` },
  user: { id: "u1", name: "Nina", handle: "nina" },
  ...extra,
});

describe("Jamendo", () => {
  test("a track keeps its artist, cover, stream and licence, and links back", () => {
    const [track] = fromJamendo([
      {
        id: "1848357",
        name: "Nuit claire",
        duration: 201,
        artist_id: "7",
        artist_name: "Nina",
        image: "https://usercontent.jamendo.com/?type=album&id=1",
        audio: "https://prod-1.storage.jamendo.com/?trackid=1848357&format=mp32",
        shareurl: "https://www.jamendo.com/track/1848357",
        license_ccurl: "http://creativecommons.org/licenses/by-nc-nd/3.0/",
      },
      { id: "2", name: "Sans flux" },
    ]);
    expect(track).toEqual({
      id: "jamendo:1848357",
      title: "Nuit claire",
      artist: { id: "jamendo:7", name: "Nina" },
      cover: { url: "https://usercontent.jamendo.com/?type=album&id=1", credit: null },
      durationMs: 201_000,
      isAi: false,
      origin: {
        platform: "jamendo",
        page: "https://www.jamendo.com/track/1848357",
        audio: "https://prod-1.storage.jamendo.com/?trackid=1848357&format=mp32",
        license: "CC BY-NC-ND 3.0",
      },
    });
  });

  test("licence names", () => {
    expect(licenseName("https://creativecommons.org/licenses/by/4.0/")).toBe("CC BY 4.0");
    expect(licenseName("")).toBeNull();
  });
});

describe("Audius", () => {
  test("gated, unstreamable or broken tracks are left out", () => {
    const tracks = fromAudius([
      audiusTrack("a"),
      audiusTrack("b", { is_stream_gated: true }),
      audiusTrack("c", { is_streamable: false }),
      audiusTrack("d", { access: { stream: false, download: false } }),
      { id: "e" },
    ]);
    expect(tracks.map((track) => track.id)).toEqual(["audius:a"]);
    expect(tracks[0]?.origin).toEqual({
      platform: "audius",
      page: "https://audius.co/nina/titre-a",
      audio: "/api/discover/audius/a/audio",
      license: null,
    });
  });
});

describe("the Découvrir page", () => {
  test("without a Jamendo id, Audius only; a platform that fails does not empty the page", async () => {
    const calls: string[] = [];
    const fetchMock = spyOn(globalThis, "fetch").mockImplementation((async (input: URL) => {
      calls.push(input.toString());
      return Response.json({ data: [audiusTrack("a")] });
    }) as unknown as typeof fetch);
    const warn = spyOn(console, "warn").mockImplementation(() => undefined);
    try {
      const page = await discover(genreById("jazz"));
      expect(page.shelves).toEqual([
        { platform: "audius", tracks: fromAudius([audiusTrack("a")]), failed: false },
      ]);
      // The trends, then the first tracks' files found ahead of time.
      expect(calls[0]).toBe(
        "https://api.audius.co/v1/tracks/trending?limit=30&time=week&genre=Jazz",
      );

      fetchMock.mockImplementation(
        (async () => new Response("", { status: 503 })) as unknown as typeof fetch,
      );
      const down = await discover(genreById("rock"));
      expect(down.shelves).toEqual([{ platform: "audius", tracks: [], failed: true }]);
      expect(await searchPlatforms("nuit")).toEqual({
        platforms: ["audius"],
        tracks: [],
        artists: [],
        unreachable: ["audius"],
      });
    } finally {
      fetchMock.mockRestore();
      warn.mockRestore();
    }
  });
});
