import { Elysia } from "elysia";
import type { Image } from "@ondify/db";
import {
  LICENSES,
  categorySchema,
  nameKey,
  trackSheetSchema,
  type CategoryRow,
  type License,
  type LibraryPage,
  type TrackSheetPage,
} from "@ondify/shared";
import { aiCategory, sheetCategories } from "../categories";
import { isMissing, isTaken, prisma } from "../db";
import { deleteImage, imageFromChoice, imageFromUpload, imageView } from "../images";
import { USER_AGENT, searchCovers } from "../lookup";
import { adminGuard } from "./guard";

const isLicense = (value: string | null): value is License =>
  LICENSES.some((license) => license === value);

async function categoryRows(): Promise<CategoryRow[]> {
  const categories = await prisma.category.findMany({
    orderBy: { name: "asc" },
    include: { _count: { select: { tracks: true } } },
  });
  return categories.map((category) => ({
    id: category.id,
    name: category.name,
    isAi: category.key !== null,
    trackCount: category._count.tracks,
  }));
}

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

  // Sheets still to fill in come first. shortcut: the 500 latest tracks, paginate past that.
  .get("/library", async (): Promise<LibraryPage> => {
    const [tracks, categories] = await Promise.all([
      prisma.track.findMany({
        where: { status: { in: ["PROCESSING", "READY"] } },
        orderBy: [{ publishedAt: { sort: "desc", nulls: "first" } }, { createdAt: "desc" }],
        take: 500,
        include: { artist: true, cover: true, categories: { orderBy: { name: "asc" } } },
      }),
      categoryRows(),
    ]);
    return {
      tracks: tracks.map((track) => ({
        id: track.id,
        title: track.title,
        artistName: track.artist?.name ?? null,
        categoryNames: track.categories.map((category) => category.name),
        cover: imageView(track.cover),
        durationMs: track.durationMs,
        status: track.status,
        published: track.publishedAt !== null,
      })),
      categories,
    };
  })

  .get("/tracks/:id/sheet", async ({ params, status }) => {
    const [track, artists, categories, ai] = await Promise.all([
      prisma.track.findUnique({
        where: { id: params.id },
        include: { artist: true, cover: true, categories: { select: { id: true } } },
      }),
      prisma.artist.findMany({ orderBy: { name: "asc" }, select: { id: true, name: true } }),
      categoryRows(),
      aiCategory(),
    ]);
    if (!track) return status(404, { message: "Ce morceau n'existe plus." });
    const ids = track.categories.map((category) => category.id);
    return {
      track: {
        id: track.id,
        title: track.title,
        originalName: track.originalName,
        status: track.status,
        sourceFormat: track.sourceFormat,
        audioFormat: track.audioFormat,
        durationMs: track.durationMs,
        tags: (track.tags ?? {}) as TrackSheetPage["track"]["tags"],
        artist: track.artist ? { id: track.artist.id, name: track.artist.name } : null,
        categoryIds: ids.filter((id) => id !== ai),
        isAi: ids.includes(ai),
        license: isLicense(track.license) ? track.license : null,
        published: track.publishedAt !== null,
        cover: imageView(track.cover),
      },
      artists,
      categories: categories.filter((category) => !category.isAi),
    } satisfies TrackSheetPage;
  })

  // Saving the sheet publishes the track: listeners see it from then on.
  .put("/tracks/:id/sheet", async ({ params, body, status }) => {
    const parsed = trackSheetSchema.safeParse(body);
    if (!parsed.success) return status(400, { message: "Vérifie le titre et la licence." });
    const { title, artistId, isAi, categoryIds, license } = parsed.data;
    const ids = sheetCategories(categoryIds, isAi, await aiCategory());
    const [track, known, artist] = await Promise.all([
      prisma.track.findUnique({ where: { id: params.id } }),
      prisma.category.count({ where: { id: { in: ids } } }),
      artistId ? prisma.artist.findUnique({ where: { id: artistId } }) : null,
    ]);
    if (!track) return status(404, { message: "Ce morceau n'existe plus." });
    if (track.status !== "READY") {
      return status(409, { message: "Attends la fin de la conversion pour enregistrer la fiche." });
    }
    if (known !== ids.length || (artistId && !artist)) {
      return status(409, {
        message: "Une catégorie ou l'artiste a été supprimé. Recharge la page.",
      });
    }
    await prisma.track.update({
      where: { id: track.id },
      data: {
        title,
        license,
        artist: artistId ? { connect: { id: artistId } } : { disconnect: true },
        categories: { set: ids.map((id) => ({ id })) },
        publishedAt: track.publishedAt ?? new Date(),
      },
    });
    return { ok: true as const };
  })

  .get("/tracks/:id/cover-proposals", async ({ query, status }) => {
    const title = (query.title ?? "").trim();
    if (!title) return status(400, { message: "Donne d'abord un titre au morceau." });
    try {
      return await searchCovers(title, query.artist?.trim() || null);
    } catch {
      return status(502, { message: "MusicBrainz ne répond pas. Réessaie dans un instant." });
    }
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
      return { id: category.id, name: category.name, isAi: false, trackCount: 0 };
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
    await prisma.category.deleteMany({ where: { id: params.id } });
    return { ok: true as const };
  });
