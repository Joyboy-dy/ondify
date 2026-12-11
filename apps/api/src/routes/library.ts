import { Elysia } from "elysia";
import type { Image, Prisma } from "@ondify/db";
import {
  ADMIN_PAGE_SIZE,
  AI_CATEGORY_KEY,
  CHOICE_KINDS,
  LIBRARY_STATES,
  LICENSES,
  PICKS_CATEGORY_KEY,
  bulkTracksSchema,
  categorySchema,
  clampPage,
  isTimed,
  libraryQuerySchema,
  nameKey,
  parseLyrics,
  searchFold,
  trackSheetSchema,
  wasConverted,
  type BulkTracksResponse,
  type CategoryRow,
  type License,
  type LibraryQuery,
  type LibraryPage,
  type LibrarySort,
  type LibraryState,
  type LyricsSummary,
  type TrackSheetPage,
} from "@ondify/shared";
import { aiCategory, sheetCategories } from "../categories";
import { isMissing, isTaken, prisma } from "../db";
import { deleteImage, imageFromChoice, imageFromUpload, imageView } from "../images";
import { deezerFirst, searchDeezerCovers } from "../deezer";
import { USER_AGENT, searchCovers } from "../lookup";
import { removeTrack } from "../tracks";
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
    isAi: category.key === AI_CATEGORY_KEY,
    isPicks: category.key === PICKS_CATEGORY_KEY,
    trackCount: category._count.tracks,
    cover: imageView(category.cover),
  }));
}

/** The two categories a migration made, which keep their name and are never deleted: their
 *  name in a sentence, or null for any other. */
function lockedName(key: string | null | undefined): string | null {
  if (key === AI_CATEGORY_KEY) return "La catégorie IA";
  if (key === PICKS_CATEGORY_KEY) return "La sélection « Recommandé par Ondify »";
  return null;
}

/** Failed imports stay in Admin · Importer, where they can be sent again. A track kept for the
 *  team (hidden from listeners after its sheet was saved) keeps its licence: one without is still
 *  to fill in. */
const STATE_FILTERS: Record<LibraryState, Prisma.TrackWhereInput> = {
  tous: { status: { in: ["PROCESSING", "READY"] } },
  "a-remplir": { status: "READY", publishedAt: null, license: null },
  visibles: { status: "READY", publishedAt: { not: null } },
  equipe: { status: "READY", publishedAt: null, license: { not: null } },
  "en-conversion": { status: "PROCESSING" },
};

const SORTS: Record<LibrarySort, Prisma.TrackOrderByWithRelationInput[]> = {
  // Sheets still to fill in come first.
  recents: [
    { publishedAt: { sort: "desc", nulls: "first" } },
    { createdAt: "desc" },
    { id: "asc" },
  ],
  titre: [{ searchKey: "asc" }, { id: "asc" }],
  duree: [{ durationMs: { sort: "asc", nulls: "last" } }, { id: "asc" }],
};

/** What the search and the filters keep, whatever the state. */
function narrowedBy({ q = "", genre, categorie, artiste, paroles }: LibraryQuery) {
  const words = searchFold(q);
  return [
    words
      ? {
          OR: [{ searchKey: { contains: words } }, { artist: { searchKey: { contains: words } } }],
        }
      : {},
    genre ? { genreId: genre } : {},
    categorie ? { categories: { some: { id: categorie } } } : {},
    artiste ? { artistId: artiste } : {},
    paroles === "sans" ? { OR: [{ lyrics: null }, { lyrics: "" }] } : {},
  ] satisfies Prisma.TrackWhereInput[];
}

const NAMED = { select: { id: true, name: true } } as const;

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

  // shortcut: the search scans folded titles and names (LIKE), fine for some tens of thousands
  // of tracks; past that, a trigram index on searchKey.
  .get("/library", async ({ query }): Promise<LibraryPage> => {
    const parsed = libraryQuerySchema.parse(query);
    const { etat = "tous", tri = "recents", page: asked = 1, genre, categorie, artiste } = parsed;
    const narrowed = narrowedBy(parsed);
    const [counted, genreChoice, category, artist] = await Promise.all([
      Promise.all(
        LIBRARY_STATES.map((state) =>
          prisma.track.count({ where: { AND: [STATE_FILTERS[state], ...narrowed] } }),
        ),
      ),
      genre ? prisma.genre.findUnique({ where: { id: genre }, ...NAMED }) : null,
      categorie ? prisma.category.findUnique({ where: { id: categorie }, ...NAMED }) : null,
      artiste ? prisma.artist.findUnique({ where: { id: artiste }, ...NAMED }) : null,
    ]);
    const counts = Object.fromEntries(
      LIBRARY_STATES.map((state, index) => [state, counted[index] ?? 0]),
    ) as Record<LibraryState, number>;
    const total = counts[etat];
    const page = clampPage(asked, total);
    const tracks = await prisma.track.findMany({
      where: { AND: [STATE_FILTERS[etat], ...narrowed] },
      orderBy: SORTS[tri],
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
        hidden: track.status === "READY" && track.publishedAt === null && track.license !== null,
      })),
      total,
      page,
      pageSize: ADMIN_PAGE_SIZE,
      counts,
      filters: { genre: genreChoice, category, artist },
    };
  })

  // The filters' lists, searched by name: the first few that match, never the whole list.
  // shortcut: genres and categories match their name without folding accents (ILIKE); give them
  // a searchKey like artists' if that misses.
  .get("/choices/:kind", async ({ params, query, status }) => {
    const kind = CHOICE_KINDS.find((entry) => entry === params.kind);
    if (!kind) return status(404, { message: "Cette liste n'existe pas." });
    const q = (typeof query.q === "string" ? query.q : "").trim().slice(0, 100);
    const take = 30;
    const named = q ? { name: { contains: q, mode: "insensitive" as const } } : {};
    if (kind === "genres") {
      return prisma.genre.findMany({
        where: named,
        orderBy: [{ position: "asc" }, { name: "asc" }],
        take,
        ...NAMED,
      });
    }
    if (kind === "categories") {
      return prisma.category.findMany({ where: named, orderBy: { name: "asc" }, take, ...NAMED });
    }
    return prisma.artist.findMany({
      where: q ? { searchKey: { contains: searchFold(q) } } : {},
      orderBy: { name: "asc" },
      take,
      ...NAMED,
    });
  })

  // The tracks chosen on a page, or every track a search and filters keep. Showing needs a
  // licence: a sheet to fill in waits for it.
  // shortcut: deleting runs track by track in the request, fine for some hundreds; move it to the
  // worker if whole libraries get deleted at once.
  .post("/tracks/bulk", async ({ body, status }) => {
    const parsed = bulkTracksSchema.safeParse(body);
    if (!parsed.success) return status(400, { message: "Cette action n'est pas valide." });
    const { ids, filter, expected, action } = parsed.data;
    const chosen: Prisma.TrackWhereInput = ids
      ? { id: { in: ids } }
      : { AND: [STATE_FILTERS[filter?.etat ?? "tous"], ...narrowedBy(filter ?? {})] };
    // The whole list: only what the admin saw. An import that just landed, or a filter that
    // reads differently here, must not add tracks to an action that cannot be undone.
    if (filter && (await prisma.track.count({ where: chosen })) !== expected) {
      return status(409, {
        message: "La liste a changé depuis son affichage. Recharge la page, puis recommence.",
      });
    }
    const done = (changed: number, skipped = 0): BulkTracksResponse => ({ changed, skipped });

    if (action.type === "show") {
      const waiting = { ...chosen, status: "READY" as const, publishedAt: null };
      const { count } = await prisma.track.updateMany({
        where: { ...waiting, license: { not: null } },
        data: { publishedAt: new Date() },
      });
      return done(count, await prisma.track.count({ where: waiting }));
    }
    if (action.type === "hide") {
      const { count } = await prisma.track.updateMany({
        where: { ...chosen, publishedAt: { not: null } },
        data: { publishedAt: null },
      });
      return done(count);
    }
    if (action.type === "genre") {
      if (action.genreId && !(await prisma.genre.findUnique({ where: { id: action.genreId } }))) {
        return status(409, { message: "Ce genre a été supprimé. Recharge la page." });
      }
      const { count } = await prisma.track.updateMany({
        where: chosen,
        data: { genreId: action.genreId },
      });
      return done(count);
    }
    if (action.type === "category") {
      const tracks = await prisma.track.findMany({ where: chosen, select: { id: true } });
      const updated = await prisma.category
        .update({
          where: { id: action.categoryId },
          data: { tracks: { connect: tracks } },
        })
        .catch((error: unknown) => {
          if (isMissing(error)) return null;
          throw error;
        });
      if (!updated) {
        return status(409, { message: "Cette catégorie a été supprimée. Recharge la page." });
      }
      return done(tracks.length);
    }
    // A file still arriving is removed from the importer, once it has arrived.
    const tracks = await prisma.track.findMany({
      where: { ...chosen, status: { not: "UPLOADING" } },
    });
    for (const track of tracks) await removeTrack(track);
    return done(
      tracks.length,
      await prisma.track.count({ where: { ...chosen, status: "UPLOADING" } }),
    );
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
      return {
        id: category.id,
        name: category.name,
        isAi: false,
        isPicks: false,
        trackCount: 0,
        cover: null,
      };
    } catch (error) {
      if (isTaken(error)) return status(409, { message: "Cette catégorie existe déjà." });
      throw error;
    }
  })

  .patch("/categories/:id", async ({ params, body, status }) => {
    const parsed = categorySchema.safeParse(body);
    if (!parsed.success) return status(400, { message: "Donne un nom de 40 caractères au plus." });
    const found = await prisma.category.findUnique({
      where: { id: params.id },
      select: { key: true },
    });
    const locked = lockedName(found?.key);
    if (locked) return status(409, { message: `${locked} garde son nom.` });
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
    const category = await prisma.category.findUnique({
      where: { id: params.id },
      select: { key: true, cover: true },
    });
    if (category?.key === AI_CATEGORY_KEY) {
      return status(409, { message: "La catégorie IA suit la case « Généré par IA »." });
    }
    const locked = lockedName(category?.key);
    if (locked)
      return status(409, { message: `${locked} reste : retire-lui des morceaux pour la vider.` });
    await prisma.category.deleteMany({ where: { id: params.id } });
    await deleteImage(category?.cover ?? null);
    return { ok: true as const };
  });
