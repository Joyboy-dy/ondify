import { Elysia } from "elysia";
import { genreMoveSchema, genreSchema, nameKey, type GenreRow } from "@ondify/shared";
import { isMissing, isTaken, prisma } from "../db";
import { deleteImage, imageView } from "../images";
import { adminGuard } from "./guard";

const gone = { message: "Ce genre n'existe plus." };
const badName = { message: "Donne un nom de 40 caractères au plus." };
const ORDER = [{ position: "asc" as const }, { name: "asc" as const }];

// shortcut: every genre in one list (a few dozen at most), paginate past a few hundred.
export async function genreRows(): Promise<GenreRow[]> {
  const genres = await prisma.genre.findMany({
    orderBy: ORDER,
    include: { cover: true, _count: { select: { tracks: true } } },
  });
  return genres.map((genre) => ({
    id: genre.id,
    name: genre.name,
    position: genre.position,
    trackCount: genre._count.tracks,
    cover: imageView(genre.cover),
  }));
}

export const genreRoutes = new Elysia({ prefix: "/admin/genres" })
  .use(adminGuard)

  .get("/", (): Promise<GenreRow[]> => genreRows())

  // A new genre goes last; the arrows move it.
  .post("/", async ({ body, status }) => {
    const parsed = genreSchema.safeParse(body);
    if (!parsed.success) return status(400, badName);
    const last = await prisma.genre.aggregate({ _max: { position: true } });
    try {
      const genre = await prisma.genre.create({
        data: {
          name: parsed.data.name,
          nameKey: nameKey(parsed.data.name),
          position: (last._max.position ?? 0) + 1,
        },
      });
      return {
        id: genre.id,
        name: genre.name,
        position: genre.position,
        trackCount: 0,
        cover: null,
      };
    } catch (error) {
      if (isTaken(error)) return status(409, { message: "Ce genre existe déjà." });
      throw error;
    }
  })

  .patch("/:id", async ({ params, body, status }) => {
    const parsed = genreSchema.safeParse(body);
    if (!parsed.success) return status(400, badName);
    try {
      await prisma.genre.update({
        where: { id: params.id },
        data: { name: parsed.data.name, nameKey: nameKey(parsed.data.name) },
      });
      return { ok: true as const };
    } catch (error) {
      if (isTaken(error)) return status(409, { message: "Un autre genre porte ce nom." });
      if (isMissing(error)) return status(404, gone);
      throw error;
    }
  })

  // Swaps with its neighbour, then numbers every genre again so equal positions cannot stick.
  .post("/:id/move", async ({ params, body, status }) => {
    const parsed = genreMoveSchema.safeParse(body);
    if (!parsed.success) return status(400, { message: "Choisis vers le haut ou vers le bas." });
    return prisma.$transaction(async (db) => {
      const ids = (await db.genre.findMany({ orderBy: ORDER, select: { id: true } })).map(
        (genre) => genre.id,
      );
      const from = ids.indexOf(params.id);
      if (from === -1) return status(404, gone);
      const to = from + (parsed.data.direction === "up" ? -1 : 1);
      const other = ids[to];
      if (other === undefined) return { ok: true as const };
      ids[to] = params.id;
      ids[from] = other;
      await Promise.all(
        ids.map((id, index) => db.genre.update({ where: { id }, data: { position: index + 1 } })),
      );
      return { ok: true as const };
    });
  })

  // The tracks stay: they only lose this genre.
  .delete("/:id", async ({ params }) => {
    const genre = await prisma.genre.findUnique({
      where: { id: params.id },
      include: { cover: true },
    });
    await prisma.genre.deleteMany({ where: { id: params.id } });
    await deleteImage(genre?.cover ?? null);
    return { ok: true as const };
  });
