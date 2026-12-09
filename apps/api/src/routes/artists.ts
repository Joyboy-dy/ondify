import { Elysia } from "elysia";
import type { Image, Prisma } from "@ondify/db";
import {
  ADMIN_PAGE_SIZE,
  artistNameSchema,
  artistSchema,
  artistsQuerySchema,
  clampPage,
  nameKey,
  searchFold,
  type ArtistOption,
  type ArtistSort,
  type ArtistSheet,
  type ArtistsPage,
} from "@ondify/shared";
import { isMissing, isTaken, prisma } from "../db";
import { deleteImage, imageFromChoice, imageFromUpload, imageView } from "../images";
import { deezerFirst, searchDeezerArtists } from "../deezer";
import { USER_AGENT, searchArtistPhotos } from "../lookup";
import { adminGuard } from "./guard";

const gone = { message: "Cet artiste n'existe plus." };

const ARTIST_ORDER: Record<ArtistSort, Prisma.ArtistOrderByWithRelationInput> = {
  nom: { searchKey: "asc" },
  recents: { createdAt: "desc" },
  morceaux: { tracks: { _count: "desc" } },
};

/** Puts a new photo on an artist and deletes the one it replaces. */
async function setPhoto(artistId: string, image: Image): Promise<boolean> {
  const artist = await prisma.artist.findUnique({
    where: { id: artistId },
    include: { photo: true },
  });
  if (!artist) {
    await deleteImage(image);
    return false;
  }
  await prisma.artist.update({ where: { id: artistId }, data: { photoId: image.id } });
  await deleteImage(artist.photo);
  return true;
}

export const artistRoutes = new Elysia({ prefix: "/admin/artists" })
  .use(adminGuard)

  .get("/", async ({ query }): Promise<ArtistsPage> => {
    const { q = "", page: asked = 1, tri = "nom", photo } = artistsQuerySchema.parse(query);
    const words = searchFold(q);
    const where: Prisma.ArtistWhereInput = {
      ...(words ? { searchKey: { contains: words } } : {}),
      ...(photo === "sans" ? { photoId: null } : {}),
    };
    const total = await prisma.artist.count({ where });
    const page = clampPage(asked, total);
    const artists = await prisma.artist.findMany({
      where,
      orderBy: [ARTIST_ORDER[tri], { id: "asc" }],
      skip: (page - 1) * ADMIN_PAGE_SIZE,
      take: ADMIN_PAGE_SIZE,
      include: { photo: true, _count: { select: { tracks: true } } },
    });
    return {
      rows: artists.map((artist) => ({
        id: artist.id,
        name: artist.name,
        photo: imageView(artist.photo),
        trackCount: artist._count.tracks,
      })),
      total,
      page,
      pageSize: ADMIN_PAGE_SIZE,
    };
  })

  // From a track sheet: a name that already exists gives back that artist.
  .post("/", async ({ body, status }) => {
    const parsed = artistNameSchema.safeParse(body);
    if (!parsed.success) return status(400, { message: "Donne un nom de 120 caractères au plus." });
    const key = nameKey(parsed.data.name);
    const artist = await prisma.artist.upsert({
      where: { nameKey: key },
      create: { name: parsed.data.name, nameKey: key },
      update: {},
      select: { id: true, name: true },
    });
    return artist satisfies ArtistOption;
  })

  .get("/:id", async ({ params, status }) => {
    const artist = await prisma.artist.findUnique({
      where: { id: params.id },
      include: {
        photo: true,
        tracks: {
          orderBy: { title: "asc" },
          take: ADMIN_PAGE_SIZE,
          select: {
            id: true,
            title: true,
            publishedAt: true,
            status: true,
            license: true,
            cover: true,
          },
        },
        _count: { select: { tracks: true } },
      },
    });
    if (!artist) return status(404, gone);
    return {
      id: artist.id,
      name: artist.name,
      bio: artist.bio ?? "",
      links: artist.links,
      photo: imageView(artist.photo),
      tracks: artist.tracks.map((track) => ({
        id: track.id,
        title: track.title,
        cover: imageView(track.cover),
        published: track.publishedAt !== null,
        hidden: track.status === "READY" && track.publishedAt === null && track.license !== null,
      })),
      trackTotal: artist._count.tracks,
    } satisfies ArtistSheet;
  })

  .put("/:id", async ({ params, body, status }) => {
    const parsed = artistSchema.safeParse(body);
    if (!parsed.success) {
      return status(400, { message: "Vérifie le nom, la bio et les liens (adresses en https)." });
    }
    const { name, bio, links } = parsed.data;
    try {
      await prisma.artist.update({
        where: { id: params.id },
        data: { name, nameKey: nameKey(name), bio: bio || null, links },
      });
      return { ok: true as const };
    } catch (error) {
      if (isTaken(error)) return status(409, { message: "Un autre artiste porte déjà ce nom." });
      if (isMissing(error)) return status(404, gone);
      throw error;
    }
  })

  // Its tracks stay, without an artist.
  .delete("/:id", async ({ params }) => {
    const artist = await prisma.artist.findUnique({
      where: { id: params.id },
      include: { photo: true },
    });
    if (artist) {
      await prisma.artist.delete({ where: { id: artist.id } });
      await deleteImage(artist.photo);
    }
    return { ok: true as const };
  })

  .get("/:id/photo-proposals", async ({ query, status }) => {
    const name = (query.name ?? "").trim();
    if (!name) return status(400, { message: "Donne d'abord un nom à l'artiste." });
    const found = await deezerFirst(searchDeezerArtists(name), searchArtistPhotos(name));
    return (
      found ??
      status(502, { message: "Deezer et Wikidata ne répondent pas. Réessaie dans un instant." })
    );
  })

  .post("/:id/photo", async ({ params, body, status }) => {
    const image = await imageFromChoice(body, USER_AGENT);
    if (!(await setPhoto(params.id, image))) return status(404, gone);
    return imageView(image);
  })

  .post(
    "/:id/photo/file",
    async ({ params, request, status }) => {
      const image = await imageFromUpload(request);
      if (!(await setPhoto(params.id, image))) return status(404, gone);
      return imageView(image);
    },
    { parse: "none" },
  );
