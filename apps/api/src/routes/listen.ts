import { Elysia } from "elysia";
import type { Prisma } from "@ondify/db";
import {
  AI_CATEGORY_KEY,
  isAdmin,
  parseLyrics,
  type ArtistPage,
  type ArtistRow,
  type CategoryPage,
  type CategoryRow,
  type HomePage,
  type Role,
  type SearchResults,
  type Shelf,
  type TrackCard,
  type TrackLyrics,
} from "@ondify/shared";
import { prisma } from "../db";
import { imageView } from "../images";
import { parseRange } from "../range";
import { s3 } from "../storage";
import { memberGuard } from "./guard";

/** What listeners may see: converted, with a saved sheet. */
const PUBLISHED = {
  status: "READY",
  publishedAt: { not: null },
} satisfies Prisma.TrackWhereInput;

/** Admins also hear a converted track whose sheet is not saved yet, to check it from the sheet. */
export const audibleBy = (role: Role): Prisma.TrackWhereInput =>
  isAdmin(role) ? { status: "READY" } : PUBLISHED;

export const CARD = {
  artist: { select: { id: true, name: true } },
  cover: true,
  categories: { where: { key: AI_CATEGORY_KEY }, select: { id: true } },
} satisfies Prisma.TrackInclude;

export const toCard = (track: Prisma.TrackGetPayload<{ include: typeof CARD }>): TrackCard => ({
  id: track.id,
  title: track.title,
  artist: track.artist,
  cover: imageView(track.cover),
  durationMs: track.durationMs ?? 0,
  isAi: track.categories.length > 0,
});

const PUBLISHED_COUNT = { _count: { select: { tracks: { where: PUBLISHED } } } } as const;

const toCategoryRow = (category: {
  id: string;
  name: string;
  key: string | null;
  _count: { tracks: number };
}): CategoryRow => ({
  id: category.id,
  name: category.name,
  isAi: category.key !== null,
  trackCount: category._count.tracks,
});

/** Newest first. shortcut: `take` caps long lists, paginate once a page holds more. */
async function publishedTracks(where: Prisma.TrackWhereInput, take: number): Promise<TrackCard[]> {
  const tracks = await prisma.track.findMany({
    where: { ...where, ...PUBLISHED },
    orderBy: [{ publishedAt: "desc" }, { id: "asc" }],
    take,
    include: CARD,
  });
  return tracks.map(toCard);
}

/** Artists with something to play, and how many of their tracks are published. */
async function artistRows(where: Prisma.ArtistWhereInput, take?: number): Promise<ArtistRow[]> {
  const artists = await prisma.artist.findMany({
    where: { ...where, tracks: { some: PUBLISHED } },
    orderBy: { name: "asc" },
    take,
    include: { photo: true, ...PUBLISHED_COUNT },
  });
  return artists.map((artist) => ({
    id: artist.id,
    name: artist.name,
    photo: imageView(artist.photo),
    trackCount: artist._count.tracks,
  }));
}

/** Everything a listener reads: the catalogue and the audio. Admins see the same. */
export const listenRoutes = new Elysia()
  .use(memberGuard)

  // shortcut: every artist on the shelf (it scrolls on its own), cap it past a few hundred.
  .get("/shelf", async (): Promise<Shelf> => {
    const [categories, artists] = await Promise.all([
      prisma.category.findMany({
        where: { tracks: { some: PUBLISHED } },
        orderBy: { name: "asc" },
        include: {
          ...PUBLISHED_COUNT,
          // shortcut: Prisma may read every published link and keep two per category in memory;
          // fine for a personal library, a lateral join past tens of thousands of tracks.
          tracks: {
            where: PUBLISHED,
            orderBy: { publishedAt: "desc" },
            take: 2,
            select: { id: true, cover: true },
          },
        },
      }),
      artistRows({}),
    ]);
    return {
      categories: categories.map((category) => ({
        ...toCategoryRow(category),
        covers: category.tracks.map((track) => ({ id: track.id, cover: imageView(track.cover) })),
      })),
      artists,
    };
  })

  .get("/home", async (): Promise<HomePage> => {
    const [recent, ai] = await Promise.all([
      publishedTracks({}, 12),
      prisma.category.findUnique({ where: { key: AI_CATEGORY_KEY }, include: PUBLISHED_COUNT }),
    ]);
    if (!ai?._count.tracks) return { recent, ai: null };
    const tracks = await publishedTracks({ categories: { some: { id: ai.id } } }, 5);
    return { recent, ai: { id: ai.id, trackCount: ai._count.tracks, tracks } };
  })

  .get("/search", async ({ query }): Promise<SearchResults> => {
    const text = (query.q ?? "").trim().slice(0, 100);
    if (!text) return { tracks: [], artists: [] };
    const contains = { contains: text, mode: "insensitive" } as const;
    const [tracks, artists] = await Promise.all([
      publishedTracks({ OR: [{ title: contains }, { artist: { name: contains } }] }, 50),
      artistRows({ name: contains }, 12),
    ]);
    return { tracks, artists };
  })

  .get("/categories/:id", async ({ params, status }) => {
    const category = await prisma.category.findUnique({
      where: { id: params.id },
      include: PUBLISHED_COUNT,
    });
    if (!category) return status(404, { message: "Cette catégorie n'existe plus." });
    const tracks = await publishedTracks({ categories: { some: { id: category.id } } }, 500);
    return { category: toCategoryRow(category), tracks } satisfies CategoryPage;
  })

  .get("/artists/:id", async ({ params, status }) => {
    const artist = await prisma.artist.findUnique({
      where: { id: params.id },
      include: { photo: true },
    });
    if (!artist) return status(404, { message: "Cet artiste n'existe plus." });
    return {
      artist: {
        id: artist.id,
        name: artist.name,
        bio: artist.bio ?? "",
        links: artist.links,
        photo: imageView(artist.photo),
      },
      tracks: await publishedTracks({ artistId: artist.id }, 500),
    } satisfies ArtistPage;
  })

  .get("/tracks/:id/lyrics", async ({ actor, params, status }) => {
    const track = await prisma.track.findFirst({
      where: { id: params.id, ...audibleBy(actor.role) },
      select: { lyrics: true },
    });
    if (!track) return status(404, { message: "Ce morceau n'est plus disponible." });
    return { lines: parseLyrics(track.lyrics ?? "") } satisfies TrackLyrics;
  })

  // Browsers ask for the audio in ranges, to start fast and to seek.
  .get("/tracks/:id/audio", async ({ actor, params, request, status }) => {
    const track = await prisma.track.findFirst({
      where: { id: params.id, ...audibleBy(actor.role) },
      select: { audioKey: true, audioFormat: true, audioBytes: true },
    });
    if (!track?.audioKey || track.audioBytes === null) {
      return status(404, { message: "Ce morceau n'est plus disponible." });
    }
    const size = Number(track.audioBytes);
    const range = parseRange(request.headers.get("range"), size);
    if (range === "unsatisfiable") {
      return new Response(null, { status: 416, headers: { "content-range": `bytes */${size}` } });
    }
    const headers = {
      "content-type": track.audioFormat === "mp3" ? "audio/mpeg" : "audio/mp4",
      "accept-ranges": "bytes",
      // A track's audio never changes once converted.
      "cache-control": "private, max-age=31536000, immutable",
    };
    const file = s3.file(track.audioKey);
    if (!range) {
      return new Response(file.stream(), {
        headers: { ...headers, "content-length": String(size) },
      });
    }
    return new Response(file.slice(range.start, range.end + 1).stream(), {
      status: 206,
      headers: {
        ...headers,
        "content-length": String(range.end - range.start + 1),
        "content-range": `bytes ${range.start}-${range.end}/${size}`,
      },
    });
  });
