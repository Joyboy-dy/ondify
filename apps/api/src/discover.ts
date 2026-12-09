import { z } from "zod";
import type {
  DiscoverGenre,
  DiscoverPage,
  DiscoverShelf,
  Platform,
  TrackCard,
} from "@ondify/shared";
import { getEnv } from "./env";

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
  artwork: z.object({ "480x480": z.string().optional() }).nullable().optional(),
  user: z.object({ id: z.string(), name: z.string() }),
});

const audiusReply = z.object({ data: z.array(z.unknown()) });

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

export function fromJamendo(results: unknown[]): TrackCard[] {
  return valid(jamendoTrack, results).map((track) => ({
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
  }));
}

/** Skips what Audius will not stream to anyone: deleted, hidden or behind a gate. */
export function fromAudius(data: unknown[]): TrackCard[] {
  return valid(audiusTrack, data)
    .filter(
      (track) => track.is_streamable && !track.is_stream_gated && track.access?.stream !== false,
    )
    .map((track) => {
      const cover = track.artwork?.["480x480"];
      return {
        id: `audius:${track.id}`,
        title: track.title,
        artist: { id: `audius:${track.user.id}`, name: track.user.name },
        cover: cover ? { url: cover, credit: null } : null,
        durationMs: track.duration * 1000,
        isAi: false,
        origin: {
          platform: "audius",
          page: `https://audius.co${track.permalink}`,
          // Answers with a redirect to a node that holds the file, and serves byte ranges.
          audio: `https://api.audius.co/v1/tracks/${encodeURIComponent(track.id)}/stream`,
          license: null,
        },
      };
    });
}

async function getJson(url: URL): Promise<unknown> {
  const response = await fetch(url, {
    headers: { accept: "application/json" },
    signal: AbortSignal.timeout(TIMEOUT_MS),
  });
  if (!response.ok) throw new Error(`answered ${response.status}`);
  return response.json();
}

type Ask = { genre: DiscoverGenre | null; q: string };

async function jamendo({ genre, q }: Ask): Promise<TrackCard[]> {
  const url = new URL("https://api.jamendo.com/v3.0/tracks/");
  url.search = new URLSearchParams({
    client_id: getEnv().JAMENDO_CLIENT_ID,
    format: "json",
    limit: String(LIMIT),
    imagesize: "300",
    audioformat: "mp32",
    ...(q ? { search: q, boost: "popularity_total" } : { order: "popularity_week" }),
    ...(genre && !q ? { tags: genre.jamendo } : {}),
  }).toString();
  const reply = jamendoReply.parse(await getJson(url));
  if (reply.headers.code !== 0) throw new Error(`refused with code ${reply.headers.code}`);
  return fromJamendo(reply.results);
}

async function audius({ genre, q }: Ask): Promise<TrackCard[]> {
  const url = new URL(
    q ? "https://api.audius.co/v1/tracks/search" : "https://api.audius.co/v1/tracks/trending",
  );
  url.search = new URLSearchParams({
    limit: String(LIMIT),
    ...(q ? { query: q } : { time: "week" }),
    ...(genre && !q ? { genre: genre.audius } : {}),
  }).toString();
  return fromAudius(audiusReply.parse(await getJson(url)).data);
}

const sources: Record<Platform, (ask: Ask) => Promise<TrackCard[]>> = { jamendo, audius };

const TRENDS_TTL_MS = 15 * 60_000;
// shortcut: one cache per API process, fine while a single API runs; share it if that changes.
const trends = new Map<string, { at: number; tracks: TrackCard[] }>();

async function shelf(platform: Platform, ask: Ask): Promise<DiscoverShelf> {
  const key = `${platform}:${ask.genre?.id ?? ""}`;
  const kept = ask.q ? undefined : trends.get(key);
  if (kept && Date.now() - kept.at < TRENDS_TTL_MS)
    return { platform, tracks: kept.tracks, failed: false };
  try {
    const tracks = await sources[platform](ask);
    if (!ask.q) trends.set(key, { at: Date.now(), tracks });
    return { platform, tracks, failed: false };
  } catch (error) {
    // Never the URL: Jamendo's carries the application id.
    console.warn(`Découvrir: ${platform} ${error instanceof Error ? error.message : "failed"}`);
    return { platform, tracks: [], failed: true };
  }
}

/** This week's trends, or what matches a search, from every platform that is set up. */
export async function discover(ask: Ask): Promise<DiscoverPage> {
  const platforms: Platform[] = getEnv().JAMENDO_CLIENT_ID ? ["jamendo", "audius"] : ["audius"];
  return { shelves: await Promise.all(platforms.map((platform) => shelf(platform, ask))) };
}
