import { Elysia } from "elysia";
import { genreById, type PlatformSearch } from "@ondify/shared";
import { discover, genreCovers, platformArtist, searchPlatforms } from "../discover";
import { bestResult, rankArtists, rankTracks } from "../ranking";
import { audiusAudio, warmAudio } from "../stream";
import { memberGuard } from "./guard";

/** Découvrir: tracks from other platforms, for everyone signed in. */
export const discoverRoutes = new Elysia()
  .use(memberGuard)
  .get("/discover", ({ query }) => discover(genreById(query.genre)))
  .get("/discover/genres", () => genreCovers())
  // The search's second half: the platforms, ranked by closeness then by plays.
  .get("/discover/search", async ({ query }): Promise<PlatformSearch> => {
    const text = (query.q ?? "").trim().slice(0, 100);
    if (!text) return { best: null, tracks: [], artists: [], unreachable: [] };
    const found = await searchPlatforms(text);
    const tracks = rankTracks(text, found.tracks).map((hit) => hit.track);
    const artists = rankArtists(text, found.artists);
    warmAudio(tracks.slice(0, 8));
    const best = bestResult(text, tracks, artists);
    // The top artist is the likeliest click: their page is fetched now, ready when it comes.
    if (best && "artist" in best) void platformArtist(best.artist.id);
    return {
      best,
      tracks,
      artists,
      unreachable: found.unreachable,
    };
  })
  // The audio element follows this to the file, found ahead of time when possible.
  .get("/discover/audius/:id/audio", async ({ params, redirect }) =>
    redirect(await audiusAudio(params.id), 302),
  );
