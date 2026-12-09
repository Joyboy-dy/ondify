import { z } from "zod";
import {
  DISCOVER_GENRES,
  type ArtistHit,
  type ArtistPage,
  type CoverRef,
  type DiscoverGenre,
  type DiscoverPage,
  type DiscoverShelf,
  type GenreCovers,
  type ImageView,
  type Platform,
  type TrackCard,
} from "@ondify/shared";
import { getEnv } from "./env";
import type { TrackHit } from "./ranking";
import { warmAudio } from "./stream";

const LIMIT = 30;
const TIMEOUT_MS = 8_000;

const jamendoTrack = z.object({
  id: z.coerce.string(),
  name: z.string(),
  duration: z.coerce.number(),
  artist_id: z.coerce.string(),
  artist_name: z.string(),
  image: z.string(),
  audio: z.string().startsWith("https://"),
  shareurl: z.string(),
  license_ccurl: z.string(),
  stats: z.object({ rate_listened_total: z.coerce.number() }).optional(),
});

const jamendoArtist = z.object({
  id: z.coerce.string(),
  name: z.string(),
  image: z.string(),
  shareurl: z.string(),
});

const jamendoReply = z.object({
  headers: z.object({ code: z.number() }),
  results: z.array(z.unknown()),
});

const audiusTrack = z.object({
  id: z.string(),
  title: z.string(),
  duration: z.number(),
  permalink: z.string(),
  is_streamable: z.boolean(),
  is_stream_gated: z.boolean(),
  access: z.object({ stream: z.boolean() }).optional(),
  artwork: z
    .object({ "480x480": z.string().optional(), mirrors: z.array(z.string()).optional() })
    .nullable()
    .optional(),
  play_count: z.number().optional(),
  user: z.object({ id: z.string(), name: z.string() }),
});

const audiusUser = z.object({
  id: z.string(),
  name: z.string(),
  handle: z.string(),
  bio: z.string().nullable().optional(),
  follower_count: z.number(),
  track_count: z.number(),
  is_deactivated: z.boolean().optional(),
  profile_picture: z
    .object({ "480x480": z.string().optional(), mirrors: z.array(z.string()).optional() })
    .nullable()
    .optional(),
});

const audiusReply = z.object({ data: z.array(z.unknown()) });
const audiusOne = z.object({ data: z.unknown() });

/** Keeps the items that read well: one odd track does not empty the list. */
const valid = <T>(schema: z.ZodType<T>, items: unknown[]): T[] =>
  items.flatMap((item) => {
    const parsed = schema.safeParse(item);
    return parsed.success ? [parsed.data] : [];
  });

/** "http://creativecommons.org/licenses/by-nc-nd/3.0/" → "CC BY-NC-ND 3.0". */
export function licenseName(url: string): string | null {
  const match = /\/licenses\/([a-z-]+)\/([\d.]+)/.exec(url);
  return match?.[1] && match[2] ? `CC ${match[1].toUpperCase()} ${match[2]}` : null;
}

function jamendoHits(results: unknown[]): TrackHit[] {
  return valid(jamendoTrack, results).map((track) => ({
    plays: track.stats?.rate_listened_total ?? 0,
    track: {
      id: `jamendo:${track.id}`,
      title: track.name,
      artist: { id: `jamendo:${track.artist_id}`, name: track.artist_name },
      cover: track.image ? { url: track.image, credit: null } : null,
      durationMs: track.duration * 1000,
      isAi: false,
      origin: {
        platform: "jamendo",
        page: track.shareurl,
        audio: track.audio,
        license: licenseName(track.license_ccurl),
      },
    },
  }));
}

export const fromJamendo = (results: unknown[]): TrackCard[] =>
  jamendoHits(results).map((hit) => hit.track);

/** Skips what Audius will not stream to anyone: deleted, hidden or behind a gate. */
function audiusHits(data: unknown[]): TrackHit[] {
  return valid(audiusTrack, data)
    .filter(
      (track) => track.is_streamable && !track.is_stream_gated && track.access?.stream !== false,
    )
    .map((track) => {
      return {
        plays: track.play_count ?? 0,
        track: {
          id: `audius:${track.id}`,
          title: track.title,
          artist: { id: `audius:${track.user.id}`, name: track.user.name },
          cover: audiusImage(track.artwork),
          durationMs: track.duration * 1000,
          isAi: false,
          origin: {
            platform: "audius",
            page: `https://audius.co${track.permalink}`,
            // Through the API, which finds where the file lives ahead of time (see stream.ts).
            audio: `/api/discover/audius/${encodeURIComponent(track.id)}/audio`,
            license: null,
          },
        },
      };
    });
}

export const fromAudius = (data: unknown[]): TrackCard[] =>
  audiusHits(data).map((hit) => hit.track);

/** Artists with something to play: Audius lists accounts that never posted a track. */
function audiusArtists(data: unknown[]): ArtistHit[] {
  return valid(audiusUser, data)
    .filter((user) => user.track_count > 0 && !user.is_deactivated)
    .map((user) => ({
      id: `audius:${user.id}`,
      name: user.name,
      photo: audiusImage(user.profile_picture),
      trackCount: user.track_count,
      platform: "audius",
      followers: user.follower_count,
    }));
}

function jamendoArtists(results: unknown[]): ArtistHit[] {
  return valid(jamendoArtist, results).map((artist) => ({
    id: `jamendo:${artist.id}`,
    name: artist.name,
    photo: imageOf(artist.image),
    trackCount: 0,
    platform: "jamendo",
    followers: null,
  }));
}

const imageOf = (url: string | undefined) => (url ? { url, credit: null } : null);

/** An Audius picture and the same file on its mirror nodes. */
function audiusImage(
  sizes: { "480x480"?: string | undefined; mirrors?: string[] | undefined } | null | undefined,
): ImageView | null {
  const url = sizes?.["480x480"];
  if (!url) return null;
  const { pathname } = new URL(url);
  const mirrors = (sizes.mirrors ?? []).flatMap((host) =>
    URL.canParse(host) ? [new URL(pathname, host).href] : [],
  );
  return { url, credit: null, mirrors };
}

async function getJson(url: URL, timeout = TIMEOUT_MS): Promise<unknown> {
  const response = await fetch(url, {
    headers: { accept: "application/json" },
    signal: AbortSignal.timeout(timeout),
  });
  if (!response.ok) throw new Error(`answered ${response.status}`);
  return response.json();
}

const audiusUrl = (path: string, params: Record<string, string>) => {
  const url = new URL(`https://api.audius.co/v1${path}`);
  url.search = new URLSearchParams(params).toString();
  return url;
};

const audiusData = async (url: URL, timeout?: number) =>
  audiusReply.parse(await getJson(url, timeout)).data;

async function jamendoResults(path: string, params: Record<string, string>, timeout?: number) {
  const url = new URL(`https://api.jamendo.com/v3.0${path}`);
  url.search = new URLSearchParams({
    client_id: getEnv().JAMENDO_CLIENT_ID,
    format: "json",
    ...params,
  }).toString();
  const reply = jamendoReply.parse(await getJson(url, timeout));
  if (reply.headers.code !== 0) throw new Error(`refused with code ${reply.headers.code}`);
  return reply.results;
}

const JAMENDO_TRACKS = { imagesize: "300", audioformat: "mp32", include: "stats" };

const trends: Record<Platform, (genre: DiscoverGenre | null) => Promise<TrackCard[]>> = {
  jamendo: async (genre) =>
    fromJamendo(
      await jamendoResults("/tracks/", {
        ...JAMENDO_TRACKS,
        limit: String(LIMIT),
        order: "popularity_week",
        ...(genre ? { tags: genre.jamendo } : {}),
      }),
    ),
  audius: async (genre) =>
    fromAudius(
      await audiusData(
        audiusUrl("/tracks/trending", {
          limit: String(LIMIT),
          time: "week",
          ...(genre ? { genre: genre.audius } : {}),
        }),
      ),
    ),
};

const platforms = (): Platform[] =>
  getEnv().JAMENDO_CLIENT_ID ? ["jamendo", "audius"] : ["audius"];

const failure = (what: string, error: unknown) =>
  // Never the URL: Jamendo's carries the application id.
  console.warn(`Découvrir: ${what} ${error instanceof Error ? error.message : "failed"}`);

const TRENDS_TTL_MS = 15 * 60_000;
// shortcut: one cache per API process, fine while a single API runs; share it if that changes.
const kept = new Map<string, { at: number; tracks: TrackCard[] }>();

async function shelf(platform: Platform, genre: DiscoverGenre | null): Promise<DiscoverShelf> {
  const key = `${platform}:${genre?.id ?? ""}`;
  const hit = kept.get(key);
  if (hit && Date.now() - hit.at < TRENDS_TTL_MS)
    return { platform, tracks: hit.tracks, failed: false };
  try {
    const tracks = await trends[platform](genre);
    kept.set(key, { at: Date.now(), tracks });
    return { platform, tracks, failed: false };
  } catch (error) {
    failure(platform, error);
    return { platform, tracks: [], failed: true };
  }
}

/** This week's trends, for a genre or for all, from every platform that is set up. */
export async function discover(genre: DiscoverGenre | null): Promise<DiscoverPage> {
  const shelves = await Promise.all(platforms().map((platform) => shelf(platform, genre)));
  // Only the lists shown: the genre tiles' covers come from shelves nobody plays yet.
  for (const { tracks } of shelves) warmAudio(tracks.slice(0, 5));
  return { shelves };
}

/** Two covers of this week's Audius tracks for each genre tile, by two different artists. */
export async function genreCovers(): Promise<GenreCovers> {
  const entries = await Promise.all(
    DISCOVER_GENRES.map(async (genre) => {
      const { tracks } = await shelf("audius", genre);
      const covers: CoverRef[] = [];
      const artists = new Set<string>();
      for (const track of tracks) {
        const by = track.artist?.id ?? track.id;
        if (!track.cover || artists.has(by)) continue;
        artists.add(by);
        covers.push({ id: track.id, cover: track.cover });
        if (covers.length === 2) break;
      }
      return [genre.id, covers] as const;
    }),
  );
  return Object.fromEntries(entries);
}

type Found = { tracks: TrackHit[]; artists: ArtistHit[] };

const searches: Record<Platform, (q: string) => Promise<Found>> = {
  jamendo: async (q) => {
    const [tracks, artists] = await Promise.all([
      jamendoResults("/tracks/", {
        ...JAMENDO_TRACKS,
        limit: String(LIMIT),
        search: q,
        boost: "popularity_total",
      }),
      jamendoResults("/artists/", { limit: "10", namesearch: q, order: "popularity_total" }),
    ]);
    return { tracks: jamendoHits(tracks), artists: jamendoArtists(artists) };
  },
  audius: async (q) => {
    const [tracks, users] = await Promise.all([
      audiusData(audiusUrl("/tracks/search", { query: q, limit: String(LIMIT) })),
      audiusData(audiusUrl("/users/search", { query: q, limit: "10" })),
    ]);
    return { tracks: audiusHits(tracks), artists: audiusArtists(users) };
  },
};

const SEARCH_TTL_MS = 5 * 60_000;
// shortcut: per API process and capped, fine for a few listeners; share it if that changes.
const searched = new Map<string, { at: number; reply: Searched }>();
type Searched = Awaited<ReturnType<typeof askPlatforms>>;

/** Tracks and artists from every platform, unranked; the platforms that did not answer. The
 *  same search again (typing back, coming back to the page) reads the last answer. */
export async function searchPlatforms(q: string): Promise<Searched> {
  const key = q.toLowerCase();
  const hit = searched.get(key);
  if (hit && Date.now() - hit.at < SEARCH_TTL_MS) return hit.reply;
  const reply = await askPlatforms(q);
  if (reply.unreachable.length === 0) {
    searched.set(key, { at: Date.now(), reply });
    if (searched.size > 200) searched.delete(searched.keys().next().value ?? "");
  }
  return reply;
}

async function askPlatforms(q: string) {
  const asked = platforms();
  const replies = await Promise.all(
    asked.map(async (platform) => {
      try {
        return { platform, found: await searches[platform](q) };
      } catch (error) {
        failure(`${platform} search`, error);
        return { platform, found: null };
      }
    }),
  );
  return {
    platforms: asked,
    tracks: replies.flatMap((reply) => reply.found?.tracks ?? []),
    artists: replies.flatMap((reply) => reply.found?.artists ?? []),
    unreachable: replies.filter((reply) => !reply.found).map((reply) => reply.platform),
  };
}

async function audiusArtistPage(own: string): Promise<ArtistPage | null> {
  const id = encodeURIComponent(own);
  const [profile, tracks] = await Promise.all([
    getJson(audiusUrl(`/users/${id}`, {})),
    audiusData(audiusUrl(`/users/${id}/tracks`, { sort: "plays", limit: "50" })),
  ]);
  const [user] = valid(audiusUser, [audiusOne.parse(profile).data]);
  if (!user) return null;
  const popular = audiusHits(tracks)
    .sort((a, b) => b.plays - a.plays)
    .map((hit) => hit.track);
  warmAudio(popular.slice(0, 5));
  return {
    artist: {
      id: `audius:${user.id}`,
      name: user.name,
      bio: user.bio ?? "",
      links: [`https://audius.co/${user.handle}`],
      photo: audiusImage(user.profile_picture),
      platform: "audius",
    },
    tracks: popular,
  };
}

async function jamendoArtistPage(own: string): Promise<ArtistPage | null> {
  const [artists, tracks] = await Promise.all([
    jamendoResults("/artists/", { id: own }),
    jamendoResults("/tracks/", {
      ...JAMENDO_TRACKS,
      artist_id: own,
      limit: "50",
      order: "popularity_total",
    }),
  ]);
  const [artist] = valid(jamendoArtist, artists);
  if (!artist) return null;
  return {
    artist: {
      id: `jamendo:${artist.id}`,
      name: artist.name,
      bio: "",
      links: [artist.shareurl],
      photo: imageOf(artist.image),
      platform: "jamendo",
    },
    tracks: fromJamendo(tracks),
  };
}

// shortcut: per API process and capped, fine for a few listeners; share it if that changes.
const visited = new Map<string, { at: number; page: Promise<ArtistPage | null> }>();

/** An artist of another platform and their most played tracks. Null when unknown there or
 *  when the platform does not answer: the page says both. */
export function platformArtist(id: string): Promise<ArtistPage | null> {
  const hit = visited.get(id);
  if (hit && Date.now() - hit.at < SEARCH_TTL_MS) return hit.page;
  // Kept while it loads too: hovering the link starts it, the click then waits on the same one.
  const page = askArtist(id);
  visited.set(id, { at: Date.now(), page });
  if (visited.size > 200) visited.delete(visited.keys().next().value ?? "");
  void page.then((found) => {
    if (!found && visited.get(id)?.page === page) visited.delete(id);
  });
  return page;
}

async function askArtist(id: string): Promise<ArtistPage | null> {
  const [platform, own] = id.split(":");
  if (!own) return null;
  try {
    if (platform === "audius") return await audiusArtistPage(own);
    if (platform === "jamendo" && getEnv().JAMENDO_CLIENT_ID) return await jamendoArtistPage(own);
  } catch (error) {
    failure(`${platform} artist`, error);
  }
  return null;
}
