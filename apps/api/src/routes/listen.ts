import { Elysia } from "elysia";
import type { Image, Prisma } from "@ondify/db";
import {
  AI_CATEGORY_KEY,
  LIBRARY_PAGE_SIZE,
  PICKS_CATEGORY_KEY,
  LIBRARY_TYPES,
  SHELF_LIMIT,
  clampPage,
  listQuerySchema,
  newsSince,
  parseLyrics,
  searchFold,
  trackSubtitle,
  type ArtistPage,
  type Role,
  type ExplorePage,
  type LibraryItem,
  type Paged,
  type ArtistRow,
  type CategoryPage,
  type CategoryRow,
  type GenrePage,
  type GenreTile,
  type HomePage,
  type NewsPage,
  type SearchPage,
  type Shelf,
  type ShelfCategory,
  type TrackCard,
  type TrackLyrics,
} from "@ondify/shared";
import { CARD, audibleBy, listedFor, toCard } from "../cards";
import { prisma } from "../db";
import { getEnv } from "../env";
import { imageView } from "../images";
import { issueMediaTicket } from "../media-ticket";
import { parseRange } from "../range";
import { bestResult, matches, rankArtists, rankTracks } from "../ranking";
import { s3 } from "../storage";
import { keptBy, likedCount, playlistRows } from "./collection";
import { memberGuard } from "./guard";

// Everything listed depends on who reads: the admin team also sees the tracks kept for it.
const listedCount = (role: Role) => ({
  _count: { select: { tracks: { where: listedFor(role) } } },
});

const toCategoryRow = (category: {
  id: string;
  name: string;
  key: string | null;
  cover: Image | null;
  _count: { tracks: number };
}): CategoryRow => ({
  id: category.id,
  name: category.name,
  isAi: category.key === AI_CATEGORY_KEY,
  isPicks: category.key === PICKS_CATEGORY_KEY,
  trackCount: category._count.tracks,
  cover: imageView(category.cover),
});

const genreTile = (role: Role) =>
  ({
    cover: true,
    ...listedCount(role),
    // The latest cover stands in for a picture the admin has not chosen.
    tracks: {
      where: { AND: [listedFor(role), { coverId: { not: null } }] },
      orderBy: { publishedAt: "desc" },
      take: 1,
      select: { cover: true },
    },
  }) satisfies Prisma.GenreInclude;

const toGenreTile = (
  genre: Prisma.GenreGetPayload<{ include: ReturnType<typeof genreTile> }>,
): GenreTile => ({
  id: genre.id,
  name: genre.name,
  trackCount: genre._count.tracks,
  cover: { id: genre.id, cover: imageView(genre.cover ?? genre.tracks[0]?.cover ?? null) },
});

const playable = (role: Role) => ({ tracks: { some: listedFor(role) } });

/** Genres with something to play, in the admin's order. */
async function genreTiles(
  role: Role,
  where: Prisma.GenreWhereInput = {},
  take?: number,
): Promise<GenreTile[]> {
  const genres = await prisma.genre.findMany({
    where: { ...where, ...playable(role) },
    orderBy: [{ position: "asc" }, { name: "asc" }],
    take,
    include: genreTile(role),
  });
  return genres.map(toGenreTile);
}

/** Newest first. shortcut: `take` caps long lists, paginate once a page holds more. */
async function listedTracks(
  role: Role,
  where: Prisma.TrackWhereInput,
  take: number,
): Promise<TrackCard[]> {
  const tracks = await prisma.track.findMany({
    where: { AND: [where, listedFor(role)] },
    orderBy: [{ publishedAt: "desc" }, { id: "asc" }],
    take,
    include: CARD,
  });
  return tracks.map(toCard);
}

/** Artists with something to play, and how many of their tracks are listed. */
async function artistRows(
  role: Role,
  where: Prisma.ArtistWhereInput,
  take?: number,
  orderBy: Prisma.ArtistOrderByWithRelationInput = { name: "asc" },
): Promise<ArtistRow[]> {
  const artists = await prisma.artist.findMany({
    where: { ...where, ...playable(role) },
    orderBy,
    take,
    include: { photo: true, ...listedCount(role) },
  });
  return artists.map((artist) => ({
    id: artist.id,
    name: artist.name,
    photo: imageView(artist.photo),
    trackCount: artist._count.tracks,
  }));
}

/** Categories that hold something to play, each with its four latest covers for its mosaic. */
async function categoryRows(
  role: Role,
  where: Prisma.CategoryWhereInput = {},
  take?: number,
): Promise<ShelfCategory[]> {
  const categories = await prisma.category.findMany({
    where: { ...where, ...playable(role) },
    orderBy: { name: "asc" },
    take,
    include: {
      cover: true,
      ...listedCount(role),
      // shortcut: Prisma may read every published link and keep four per category in memory;
      // fine for a personal library, a lateral join past tens of thousands of tracks.
      tracks: {
        where: listedFor(role),
        orderBy: { publishedAt: "desc" },
        take: 4,
        select: { id: true, cover: true },
      },
    },
  });
  return categories.map((category) => ({
    ...toCategoryRow(category),
    covers: category.tracks.map((track) => ({ id: track.id, cover: imageView(track.cover) })),
  }));
}

const NOTHING: SearchPage = { best: null, tracks: [], artists: [], categories: [], genres: [] };

type Named = { id: string; name: string };

/**
 * One page of a list in name order, filtered by name without accents. Only the page's rows are
 * read in full. shortcut: every name of the kind is read to filter it, quick up to tens of
 * thousands; give the kind a search column past that.
 */
async function namePage<T extends { id: string }>(
  names: Named[],
  query: unknown,
  load: (ids: string[]) => Promise<T[]>,
): Promise<Paged<T>> {
  const { q = "", page: asked = 1 } = listQuerySchema.parse(query);
  const kept = q ? names.filter((entry) => matches(q, entry.name)) : names;
  const page = clampPage(asked, kept.length, LIBRARY_PAGE_SIZE);
  const ids = kept
    .slice((page - 1) * LIBRARY_PAGE_SIZE, page * LIBRARY_PAGE_SIZE)
    .map((entry) => entry.id);
  const rows = new Map((ids.length ? await load(ids) : []).map((row) => [row.id, row]));
  return {
    rows: ids.flatMap((id) => rows.get(id) ?? []),
    total: kept.length,
    page,
    pageSize: LIBRARY_PAGE_SIZE,
  };
}

const NAME = { select: { id: true, name: true }, orderBy: { name: "asc" } } as const;

/** Everything a listener reads: the catalogue and the audio. Admins see the same. */
export const listenRoutes = new Elysia()
  .use(memberGuard)

  // The sidebar: the first of each kind; "Tout afficher" leads to the whole library.
  .get("/shelf", async ({ actor }): Promise<Shelf> => {
    const [playlists, categories, artists, liked, playlistTotal, categoryTotal, artistTotal] =
      await Promise.all([
        playlistRows(actor, keptBy(actor.id), { take: SHELF_LIMIT }),
        categoryRows(actor.role, {}, SHELF_LIMIT),
        artistRows(actor.role, {}, SHELF_LIMIT),
        likedCount(actor.id, actor.role),
        prisma.playlist.count({ where: keptBy(actor.id) }),
        prisma.category.count({ where: playable(actor.role) }),
        prisma.artist.count({ where: playable(actor.role) }),
      ]);
    return {
      playlists,
      categories,
      artists,
      likedCount: liked,
      totals: { playlists: playlistTotal, categories: categoryTotal, artists: artistTotal },
    };
  })

  // The whole library, one kind and one page at a time.
  .get("/library/:type", async ({ actor, params, query, status }) => {
    const type = LIBRARY_TYPES.find((entry) => entry === params.type);
    if (!type) return status(404, { message: "Cette liste n'existe pas." });
    if (type === "playlists") {
      const names = await prisma.playlist.findMany({ where: keptBy(actor.id), ...NAME });
      return namePage<LibraryItem>(names, query, async (ids) =>
        (await playlistRows(actor, { id: { in: ids } })).map((row) => ({
          kind: "playlist",
          ...row,
        })),
      );
    }
    if (type === "categories") {
      const names = await prisma.category.findMany({ where: playable(actor.role), ...NAME });
      return namePage<LibraryItem>(names, query, async (ids) =>
        (await categoryRows(actor.role, { id: { in: ids } })).map((row) => ({
          kind: "category",
          ...row,
        })),
      );
    }
    const names = await prisma.artist.findMany({ where: playable(actor.role), ...NAME });
    return namePage<LibraryItem>(names, query, async (ids) =>
      (await artistRows(actor.role, { id: { in: ids } })).map((row) => ({
        kind: "artist",
        ...row,
      })),
    );
  })

  // Every genre, in the admin's order, a page at a time.
  .get("/genres", async ({ actor, query }) => {
    const names = await prisma.genre.findMany({
      where: playable(actor.role),
      orderBy: [{ position: "asc" }, { name: "asc" }],
      select: { id: true, name: true },
    });
    return namePage(names, query, (ids) => genreTiles(actor.role, { id: { in: ids } }));
  })

  .get("/explore", async ({ actor }): Promise<ExplorePage> => {
    const { role } = actor;
    const [genres, categories, artists, genreTotal, categoryTotal, artistTotal] = await Promise.all(
      [
        genreTiles(role, {}, 18),
        categoryRows(role, {}, 12),
        // The artists with the most tracks first: the ones a listener most likely looks for.
        artistRows(role, {}, 12, { tracks: { _count: "desc" } }),
        prisma.genre.count({ where: playable(role) }),
        prisma.category.count({ where: playable(role) }),
        prisma.artist.count({ where: playable(role) }),
      ],
    );
    return {
      genres,
      categories,
      artists,
      totals: { genres: genreTotal, categories: categoryTotal, artists: artistTotal },
    };
  })

  .get("/home", async ({ actor }): Promise<HomePage> => {
    const { role } = actor;
    const [recent, picksCategory, aiCategory, categories, genres, artists, shared] =
      await Promise.all([
        listedTracks(role, {}, 12),
        prisma.category.findUnique({
          where: { key: PICKS_CATEGORY_KEY },
          include: listedCount(role),
        }),
        prisma.category.findUnique({ where: { key: AI_CATEGORY_KEY }, include: listedCount(role) }),
        categoryRows(role, {}, 8),
        genreTiles(role, {}, 8),
        artistRows(role, {}, 6, { tracks: { _count: "desc" } }),
        // The latest shared by the others, among those with something this member may hear.
        playlistRows(
          actor,
          {
            sharedAt: { not: null },
            ownerId: { not: actor.id },
            entries: { some: { track: audibleBy(role) } },
          },
          { take: 12, orderBy: { sharedAt: "desc" } },
        ),
      ]);
    const inCategory = (id: string) => ({ categories: { some: { id } } });
    const [picks, ai] = await Promise.all([
      picksCategory?._count.tracks
        ? listedTracks(role, inCategory(picksCategory.id), 12).then((tracks) => ({
            id: picksCategory.id,
            name: picksCategory.name,
            trackCount: picksCategory._count.tracks,
            tracks,
          }))
        : null,
      aiCategory?._count.tracks
        ? listedTracks(role, inCategory(aiCategory.id), 5).then((tracks) => ({
            id: aiCategory.id,
            trackCount: aiCategory._count.tracks,
            tracks,
          }))
        : null,
    ]);
    return { recent, picks, ai, categories, genres, artists, shared };
  })

  // What was published since the phone last asked, for its notifications. Bounded by `until`, so a track
  // published while the phone reads is told next time, once.
  .get("/news", async ({ actor, query }): Promise<NewsPage> => {
    const now = new Date();
    const since = newsSince(query.since, now);
    const until = now.toISOString();
    if (!since) return { until, tracks: [], trackCount: 0, categories: [] };
    const fresh = { AND: [listedFor(actor.role), { publishedAt: { gt: since, lte: now } }] };
    const [tracks, trackCount, categories] = await Promise.all([
      prisma.track.findMany({
        where: fresh,
        orderBy: { publishedAt: "desc" },
        take: 5,
        include: CARD,
      }),
      prisma.track.count({ where: fresh }),
      prisma.category.findMany({
        where: { createdAt: { gt: since, lte: now }, ...playable(actor.role) },
        orderBy: { createdAt: "desc" },
        // All of them, within reason: the phone counts them ("4 nouvelles catégories").
        take: 20,
        select: { id: true, name: true },
      }),
    ]);
    return {
      until,
      tracks: tracks
        .map(toCard)
        .map((t) => ({ id: t.id, title: t.title, subtitle: trackSubtitle(t) })),
      trackCount,
      categories,
    };
  })

  .get("/search", async ({ actor, query }): Promise<SearchPage> => {
    const text = (query.q ?? "").trim().slice(0, 100);
    if (!text) return NOTHING;
    // Folded like searchKey, which the database keeps without accents or case.
    const contains = (word: string) => ({ searchKey: { contains: searchFold(word) } });
    // The database narrows by each word; the ranking then keeps words that start with them.
    const eachWord = text
      .split(/[^\p{L}\p{N}]+/u)
      .flatMap((word) => (word ? [{ OR: [contains(word), { artist: contains(word) }] }] : []));
    if (eachWord.length === 0) return NOTHING;
    // shortcut: ranks the 200 newest tracks and 50 artists the words find, then shows the best;
    // a word found in more than that needs the ranking done by the database.
    const [found, foundArtists, categories, genres] = await Promise.all([
      listedTracks(actor.role, { AND: eachWord }, 200),
      artistRows(actor.role, contains(text), 50),
      // A few dozen of each: filtered here, where accents do not count ("electro" finds Électro).
      categoryRows(actor.role),
      genreTiles(actor.role),
    ]);
    const tracks = rankTracks(text, found).slice(0, 50);
    const artists = rankArtists(text, foundArtists).slice(0, 12);
    return {
      best: bestResult(text, tracks, artists),
      tracks,
      artists,
      categories: categories.filter((category) => matches(text, category.name)),
      genres: genres.filter((genre) => matches(text, genre.name)),
    };
  })

  .get("/categories/:id", async ({ actor, params, status }) => {
    const category = await prisma.category.findUnique({
      where: { id: params.id },
      include: { cover: true, ...listedCount(actor.role) },
    });
    if (!category) return status(404, { message: "Cette catégorie n'existe plus." });
    const tracks = await listedTracks(
      actor.role,
      { categories: { some: { id: category.id } } },
      500,
    );
    return { category: toCategoryRow(category), tracks } satisfies CategoryPage;
  })

  .get("/genres/:id", async ({ actor, params, status }) => {
    const genre = await prisma.genre.findUnique({
      where: { id: params.id },
      include: genreTile(actor.role),
    });
    if (!genre) return status(404, { message: "Ce genre n'existe plus." });
    const tracks = await listedTracks(actor.role, { genreId: genre.id }, 500);
    return {
      genre: {
        id: genre.id,
        name: genre.name,
        trackCount: genre._count.tracks,
        cover: imageView(genre.cover),
      },
      tracks,
    } satisfies GenrePage;
  })

  .get("/artists/:id", async ({ actor, params, status }) => {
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
      tracks: await listedTracks(actor.role, { artistId: artist.id }, 500),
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

  // The phone app's player and images cannot send its token: they add this ticket instead.
  .get("/media-ticket", ({ actor }) => issueMediaTicket(actor.id, getEnv().BETTER_AUTH_SECRET))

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
