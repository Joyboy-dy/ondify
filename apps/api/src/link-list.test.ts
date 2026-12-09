import "./test-env";
import { expect, test } from "bun:test";

const { coverLookupOf, listKey, toAppend } = await import("./link-list");

test("a list pasted again, shared another way, is the same list", () => {
  const shared = "https://open.spotify.com/playlist/37i9dQZF1DXcBWIGoYBM5M?si=abc&utm_source=x#top";
  expect(listKey(shared)).toBe("https://open.spotify.com/playlist/37i9dQZF1DXcBWIGoYBM5M");
  // A YouTube list is named by its query: it stays.
  const youtube = "https://www.youtube.com/playlist?list=PL123&si=abc";
  expect(listKey(youtube)).toBe("https://www.youtube.com/playlist?list=PL123");
});

test("a pasted list adds its tracks once, in its order, after those already there", () => {
  expect(toAppend(["a", "b", "a", "c"], [{ trackId: "b", position: 4 }], 10)).toEqual([
    { trackId: "a", position: 5 },
    { trackId: "c", position: 6 },
  ]);
  expect(toAppend(["a", "b", "c"], [], 2)).toEqual([
    { trackId: "a", position: 1 },
    { trackId: "b", position: 2 },
  ]);
  const full = [
    { trackId: "x", position: 1 },
    { trackId: "y", position: 2 },
  ];
  expect(toAppend(["a"], full, 2)).toEqual([]);
});

test("only Spotify and Deezer playlists bring their own cover", () => {
  expect(coverLookupOf("https://open.spotify.com/intl-fr/playlist/37i9dQZF1DX?si=1")?.source).toBe(
    "SPOTIFY",
  );
  expect(coverLookupOf("https://www.deezer.com/fr/playlist/1109890291")).toEqual({
    lookup: "https://api.deezer.com/playlist/1109890291",
    source: "DEEZER",
  });
  expect(coverLookupOf("https://open.spotify.com/album/4aawyAB9vmqN3uQ7FjRGTy")).toBeNull();
  expect(coverLookupOf("https://open.spotify.com.evil.example/playlist/37i9")).toBeNull();
  expect(coverLookupOf("https://www.youtube.com/playlist?list=PL123")).toBeNull();
});
