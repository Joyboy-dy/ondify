import { Elysia } from "elysia";
import type { Image } from "@ondify/db";
import { prisma } from "../db";
import { searchMoodCovers } from "../deezer";
import { deleteImage, imageFromChoice, imageFromUpload, imageView } from "../images";
import { USER_AGENT } from "../lookup";
import { adminGuard } from "./guard";

type Kind = "categories" | "genres";

const GONE: Record<Kind, { message: string }> = {
  categories: { message: "Cette catégorie n'existe plus." },
  genres: { message: "Ce genre n'existe plus." },
};

async function currentCover(kind: Kind, id: string) {
  const found =
    kind === "categories"
      ? await prisma.category.findUnique({ where: { id }, include: { cover: true } })
      : await prisma.genre.findUnique({ where: { id }, include: { cover: true } });
  return found ? { cover: found.cover } : null;
}

/** Puts a new cover on a tile, or none, and deletes the picture it replaces. */
async function setTileCover(kind: Kind, id: string, image: Image | null): Promise<boolean> {
  const current = await currentCover(kind, id);
  if (!current) {
    await deleteImage(image);
    return false;
  }
  const data = { coverId: image?.id ?? null };
  if (kind === "categories") await prisma.category.update({ where: { id }, data });
  else await prisma.genre.update({ where: { id }, data });
  await deleteImage(current.cover);
  return true;
}

/** The cover of a category or a genre: Deezer proposals, a sent picture, or back to the mosaic. */
export const tileCoverRoutes = (kind: Kind) =>
  new Elysia({ prefix: `/admin/${kind}/:id` })
    .use(adminGuard)

    .get("/cover-proposals", async ({ query, status }) => {
      const name = (query.name ?? "").trim();
      if (!name) return status(400, { message: "Donne d'abord un nom." });
      try {
        return await searchMoodCovers(name);
      } catch {
        return status(502, { message: "Deezer ne répond pas. Réessaie dans un instant." });
      }
    })

    .post("/cover", async ({ params, body, status }) => {
      const image = await imageFromChoice(body, USER_AGENT);
      if (!(await setTileCover(kind, params.id, image))) return status(404, GONE[kind]);
      return imageView(image);
    })

    .post(
      "/cover/file",
      async ({ params, request, status }) => {
        const image = await imageFromUpload(request);
        if (!(await setTileCover(kind, params.id, image))) return status(404, GONE[kind]);
        return imageView(image);
      },
      { parse: "none" },
    )

    .delete("/cover", async ({ params, status }) => {
      if (!(await setTileCover(kind, params.id, null))) return status(404, GONE[kind]);
      return { ok: true as const };
    });
