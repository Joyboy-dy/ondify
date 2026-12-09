import { Elysia } from "elysia";
import type { Image, Prisma } from "@ondify/db";
import {
  ADMIN_PAGE_SIZE,
  LIBRARY_STATES,
  LICENSES,
  categorySchema,
  clampPage,
  isTimed,
  libraryQuerySchema,
  nameKey,
  parseLyrics,
  trackSheetSchema,
  wasConverted,
  type CategoryRow,
  type License,
  type LibraryPage,
  type LibraryState,
  type LyricsSummary,
  type TrackSheetPage,
} from "@ondify/shared";
import { aiCategory, sheetCategories } from "../categories";
import { isMissing, isTaken, prisma } from "../db";
import { deleteImage, imageFromChoice, imageFromUpload, imageView } from "../images";
import { deezerFirst, searchDeezerCovers } from "../deezer";
import { USER_AGENT, searchCovers } from "../lookup";
import { adminGuard } from "./guard";

function lyricsSummary(lyrics: string | null): LyricsSummary {
  const lines = parseLyrics(lyrics ?? "");
  return { lines: lines.length, timed: isTimed(lines) };
}

const isLicense = (value: string | null): value is License =>
  LICENSES.some((license) => license === value);

// shortcut: every category in one list (a few dozen at most), paginate past a few hundred.
async function categoryRows(): Promise<CategoryRow[]> {
  const categories = await prisma.category.findMany({
    orderBy: { name: "asc" },
    include: { cover: true, _count: { select: { tracks: true } } },
  });
  return categories.map((category) => ({
    id: category.id,
    name: category.name,
    isAi: category.key !== null,
    trackCount: category._count.tracks,
    cover: imageView(category.cover),
  }));
}

/** Failed imports stay in Admin · Importer, where they can be sent again. */
const STATE_FILTERS: Record<LibraryState, Prisma.TrackWhereInput> = {
  tous: { status: { in: ["PROCESSING", "READY"] } },
  "a-remplir": { status: "READY", publishedAt: null },
  visibles: { status: "READY", publishedAt: { not: null } },
  "en-conversion": { status: "PROCESSING" },
};

/** Puts a new cover on a track and deletes the one it replaces. */
async function setCover(trackId: string, image: Image): Promise<boolean> {
  const track = await prisma.track.findUnique({ where: { id: trackId }, include: { cover: true } });
  if (!track) {
    await deleteImage(image);
    return false;
  }
  await prisma.track.update({ where: { id: trackId }, data: { coverId: image.id } });
  await deleteImage(track.cover);
  return true;
}

export const libraryRoutes = new Elysia({ prefix: "/admin" })
  .use(adminGuard)

  // Sheets still to fill in come first. shortcut: the search scans titles and names (ILIKE),
  // fine for some tens of thousands of tracks; past that, a trigram index.
  .get("/library", async ({ query }): Promise<LibraryPage> => {
    const { q = "", etat = "tous", page: asked = 1 } = libraryQuerySchema.parse(query);
    const search: Prisma.TrackWhereInput = q
      ? {
          OR: [
            { title: { contains: q, mode: "insensitive" } },
            { artist: { name: { contains: q, mode: "insensitive" } } },
          ],
        }
      : {};
    const counted = await Promise.all(
      LIBRARY_STATES.map((state) =>
        prisma.track.count({ where: { AND: [STATE_FILTERS[state], search] } }),
      ),
    );
    const counts = Object.fromEntries(
      LIBRARY_STATES.map((state, index) => [state, counted[index] ?? 0]),
    ) as Record<LibraryState, number>;
    const total = counts[etat];
    const page = clampPage(asked, total);
    const tracks = await prisma.track.findMany({
      where: { AND: [STATE_FILTERS[etat], search] },
      orderBy: [
        { publishedAt: { sort: "desc", nulls: "first" } },
        { createdAt: "desc" },
        { id: "asc" },
      ],
      skip: (page - 1) * ADMIN_PAGE_SIZE,
      take: ADMIN_PAGE_SIZE,
      include: { artist: true, cover: true, categories: { orderBy: { name: "asc" } } },
    });
    return {
      rows: tracks.map((track) => ({
        id: track.id,
        title: track.title,
        artistName: track.artist?.name ?? null,
        categoryNames: track.categories.map((category) => category.name),
        cover: imageView(track.cover),
        durationMs: track.durationMs,
        status: track.status,
        published: track.publishedAt !== null,
      })),
      total,
      page,
      pageSize: ADMIN_PAGE_SIZE,
      counts,
    };
  })

  // A few dozen categories at most: the whole list, without pages.
  .get("/categories", (): Promise<CategoryRow[]> => categoryRows())

  .get("/tracks/:id/sheet", async ({ params, status }) => {
    const [track, artists, categories, ai, genres] = await Promise.all([
      prisma.track.findUnique({
        where: { id: params.id },
        include: { artist: true, cover: true, categories: { select: { id: true } } },
      }),
      // shortcut: every artist name for the picker (a few kB per thousand), search the API past
      // several thousand.
      prisma.artist.findMany({ orderBy: { name: "asc" }, select: { id: true, name: true } }),
      categoryRows(),
      aiCategory(),
      prisma.genre.findMany({ orderBy: { name: "asc" }, select: { id: true, name: true } }),
    ]);
    if (!track) return status(404, { message: "Ce morceau n'existe plus." });
    const ids = track.categories.map((category) => category.id);
    return {
      track: {
        id: track.id,
        title: track.title,
        originalName: track.originalName,
        status: track.status,
        converted: wasConverted({
          sourceBytes: Number(track.sourceBytes),
          audioBytes: track.audioBytes === null ? null : Number(track.audioBytes),
        }),
        audioFormat: track.audioFormat,
        durationMs: track.durationMs,
        tags: (track.tags ?? {}) as TrackSheetPage["track"]["tags"],
        artist: track.artist ? { id: track.artist.id, name: track.artist.name } : null,
        genreId: track.genreId,
        categoryIds: ids.filter((id) => id !== ai),
        isAi: ids.includes(ai),
        license: isLicense(track.license) ? track.license : null,
        published: track.publishedAt !== null,
        cover: imageView(track.cover),
        lyrics: lyricsSummary(track.lyrics),
      },
      artists,
      categories: categories.filter((category) => !category.isAi),
      genres,
    } satisfies TrackSheetPage;
  })

  // Saving the sheet publishes the track: listeners see it from then on.
  .put("/tracks/:id/sheet", async ({ params, body, status }) => {
    const parsed = trackSheetSchema.safeParse(body);
    if (!parsed.success) return status(400, { message: "Vérifie le titre et la licence." });
    const { title, artistId, isAi, categoryIds, license, genreId } = parsed.data;
    const ids = sheetCategories(categoryIds, isAi, await aiCategory());
    const [track, known, artist, genre] = await Promise.all([
      prisma.track.findUnique({ where: { id: params.id } }),
      prisma.category.count({ where: { id: { in: ids } } }),
      artistId ? prisma.artist.findUnique({ where: { id: artistId } }) : null,
      genreId ? prisma.genre.findUnique({ where: { id: genreId } }) : null,
    ]);
    if (!track) return status(404, { message: "Ce morceau n'existe plus." });
    if (track.status !== "READY") {
      return status(409, { message: "Attends la fin de la conversion pour enregistrer la fiche." });
    }
    if (known !== ids.length || (artistId && !artist) || (genreId && !genre)) {
      return status(409, {
        message: "Une catégorie, le genre ou l'artiste a été supprimé. Recharge la page.",
      });
    }
    await prisma.track.update({
      where: { id: track.id },
      data: {
        title,
        license,
        artist: artistId ? { connect: { id: artistId } } : { disconnect: true },
        categories: { set: ids.map((id) => ({ id })) },
        ...(genreId === undefined
          ? {}
          : { genre: genreId ? { connect: { id: genreId } } : { disconnect: true } }),
        publishedAt: track.publishedAt ?? new Date(),
      },
    });
    return { ok: true as const };
  })

  .get("/tracks/:id/cover-proposals", async ({ query, status }) => {
    const title = (query.title ?? "").trim();
    if (!title) return status(400, { message: "Donne d'abord un titre au morceau." });
    const artist = query.artist?.trim() || null;
    const found = await deezerFirst(searchDeezerCovers(title, artist), searchCovers(title, artist));
    return (
      found ??
      status(502, { message: "Deezer et MusicBrainz ne répondent pas. Réessaie dans un instant." })
    );
  })

  .post("/tracks/:id/cover", async ({ params, body, status }) => {
    const image = await imageFromChoice(body, USER_AGENT);
    if (!(await setCover(params.id, image))) {
      return status(404, { message: "Ce morceau n'existe plus." });
    }
    return imageView(image);
  })

  .post(
    "/tracks/:id/cover/file",
    async ({ params, request, status }) => {
      const image = await imageFromUpload(request);
      if (!(await setCover(params.id, image))) {
        return status(404, { message: "Ce morceau n'existe plus." });
      }
      return imageView(image);
    },
    { parse: "none" },
  )

  .post("/categories", async ({ body, status }) => {
    const parsed = categorySchema.safeParse(body);
    if (!parsed.success) return status(400, { message: "Donne un nom de 40 caractères au plus." });
    try {
      const category = await prisma.category.create({
        data: { name: parsed.data.name, nameKey: nameKey(parsed.data.name) },
      });
      return { id: category.id, name: category.name, isAi: false, trackCount: 0, cover: null };
    } catch (error) {
      if (isTaken(error)) return status(409, { message: "Cette catégorie existe déjà." });
      throw error;
    }
  })

  .patch("/categories/:id", async ({ params, body, status }) => {
    const parsed = categorySchema.safeParse(body);
    if (!parsed.success) return status(400, { message: "Donne un nom de 40 caractères au plus." });
    if (params.id === (await aiCategory())) {
      return status(409, { message: "La catégorie IA garde son nom." });
    }
    try {
      await prisma.category.update({
        where: { id: params.id },
        data: { name: parsed.data.name, nameKey: nameKey(parsed.data.name) },
      });
      return { ok: true as const };
    } catch (error) {
      if (isTaken(error)) return status(409, { message: "Une autre catégorie porte ce nom." });
      if (isMissing(error)) return status(404, { message: "Cette catégorie n'existe plus." });
      throw error;
    }
  })

  // The tracks stay: they only leave this category.
  .delete("/categories/:id", async ({ params, status }) => {
    if (params.id === (await aiCategory())) {
      return status(409, { message: "La catégorie IA suit la case « Généré par IA »." });
    }
    const category = await prisma.category.findUnique({
      where: { id: params.id },
      include: { cover: true },
    });
    await prisma.category.deleteMany({ where: { id: params.id } });
    await deleteImage(category?.cover ?? null);
    return { ok: true as const };
  });
