import "./test-env";
import { expect, test } from "bun:test";

const { artistTracks, coverLookupOf, listKey, spotifyArtist } = await import("./link-list");

test("a list pasted again, shared another way, is the same list", () => {
  const shared = "https://open.spotify.com/playlist/37i9dQZF1DXcBWIGoYBM5M?si=abc&utm_source=x#top";
  expect(listKey(shared)).toBe("https://open.spotify.com/playlist/37i9dQZF1DXcBWIGoYBM5M");
  // A YouTube list is named by its query: it stays.
  const youtube = "https://www.youtube.com/playlist?list=PL123&si=abc";
  expect(listKey(youtube)).toBe("https://www.youtube.com/playlist?list=PL123");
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

test("an artist page brings its popular tracks, as links Reclip takes", () => {
  const data = {
    props: {
      pageProps: {
        state: {
          data: {
            entity: {
              name: "Lady Gaga",
              trackList: [
                {
                  uri: "spotify:track:7so0lgd0zP2Sbgs2d7a1SZ",
                  title: "Die With A Smile",
                  subtitle: "Lady Gaga,\u00a0Bruno Mars",
                },
                { uri: "spotify:episode:1", title: "Not a track" },
              ],
            },
          },
        },
      },
    },
  };
  const html = `<script id="__NEXT_DATA__" type="application/json">${JSON.stringify(data)}</script>`;
  expect(spotifyArtist(html)).toEqual({
    title: "Lady Gaga",
    entries: [
      {
        url: "https://open.spotify.com/track/7so0lgd0zP2Sbgs2d7a1SZ",
        title: "Lady Gaga, Bruno Mars - Die With A Smile",
      },
    ],
  });
});

test("a link that names no artist is left to Reclip", async () => {
  expect(await artistTracks("https://open.spotify.com/playlist/37i9dQZF1DX")).toBeNull();
  expect(await artistTracks("https://open.spotify.com.evil.example/artist/1HY2")).toBeNull();
  expect(await artistTracks("https://www.youtube.com/@ladygaga")).toBeNull();
});
