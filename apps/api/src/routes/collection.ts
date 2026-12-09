import { Elysia } from "elysia";
import type { Image, Prisma } from "@ondify/db";
import {
  MAX_PLAYLISTS,
  MAX_PLAYLIST_TRACKS,
  genreMoveSchema,
  newPlaylistSchema,
  playlistNameSchema,
  playlistShareSchema,
  playlistToneSchema,
  playlistTracksSchema,
  type PlaylistChoice,
  type PlaylistLook,
  type PlaylistPage,
  type PlaylistRow,
  type Role,
  type TrackCard,
} from "@ondify/shared";
import { CARD, audibleBy, toCard } from "../cards";
import { prisma } from "../db";
import { deleteImage, imageFromUpload, imageView } from "../images";
import { memberGuard } from "./guard";

const gone = { message: "Cette playlist n'existe plus." };
const badName = { message: "Donne-lui un nom de 60 caractères au plus." };
const unavailable = { message: "Ce morceau n'est plus disponible." };

type Viewer = { id: string; role: Role };

/** What a member keeps: their own playlists, and the shared ones they saved while still shared. */
export const keptBy = (userId: string) =>
  ({
    OR: [{ ownerId: userId }, { sharedAt: { not: null }, saves: { some: { userId } } }],
  }) satisfies Prisma.PlaylistWhereInput;

/** What a member may open and play: their own playlists, and every shared one. */
export const readableBy = (userId: string) =>
  ({ OR: [{ ownerId: userId }, { sharedAt: { not: null } }] }) satisfies Prisma.PlaylistWhereInput;

/** Playlists by name unless told otherwise, each with its first four covers for its mosaic, as
 *  `viewer` sees them: their counts leave out the tracks this member may not hear. */
export async function playlistRows(
  viewer: Viewer,
  where: Prisma.PlaylistWhereInput,
  {
    take,
    orderBy = { name: "asc" },
  }: { take?: number; orderBy?: Prisma.PlaylistOrderByWithRelationInput } = {},
): Promise<PlaylistRow[]> {
  const heard = { track: audibleBy(viewer.role) };
  const playlists = await prisma.playlist.findMany({
    where,
    orderBy,
    take,
    include: {
      cover: true,
      owner: { select: { name: true } },
      _count: { select: { entries: { where: heard } } },
      entries: {
        where: heard,
        orderBy: [{ position: "asc" }, { addedAt: "asc" }],
        take: 4,
        select: { track: { select: { id: true, cover: true } } },
      },
    },
  });
  return playlists.map((playlist) => ({
    id: playlist.id,
    name: playlist.name,
    trackCount: playlist._count.entries,
    covers: playlist.entries.map(({ track }) => ({ id: track.id, cover: imageView(track.cover) })),
    cover: imageView(playlist.cover),
    tone: playlist.tone,
    owner: playlist.ownerId === viewer.id ? null : playlist.owner.name,
  }));
}

const ownPlaylist = (ownerId: string, id: string) =>
  prisma.playlist.findFirst({ where: { id, ownerId }, select: { id: true, cover: true } });

/**
 * Gives a playlist its new look and deletes the picture it replaces. Null when the playlist is
 * gone, and the new picture is deleted with it.
 * shortcut: two pictures sent at the same instant may leave the first one stored and unused,
 * read and update under a lock if that ever shows in the storage figures.
 */
async function setLook(
  ownerId: string,
  id: string,
  tone: string | null,
  image: Image | null,
): Promise<PlaylistLook | null> {
  const playlist = await ownPlaylist(ownerId, id);
  const { count } = playlist
    ? await prisma.playlist.updateMany({
        where: { id, ownerId },
        data: { tone, coverId: image?.id ?? null },
      })
    : { count: 0 };
  if (!count) {
    await deleteImage(image);
    return null;
  }
  await deleteImage(playlist?.cover ?? null);
  return { cover: imageView(image), tone };
}

export const likedCount = (userId: string, role: Role) =>
  prisma.trackLike.count({ where: { userId, track: audibleBy(role) } });

/** A track the listener may hear, or null. */
const heardTrack = (id: string, role: Role) =>
  prisma.track.findFirst({ where: { id, ...audibleBy(role) }, select: { id: true } });

/** Of these tracks, those the person may hear, each once, in the order given. */
async function heardTracks(ids: string[], role: Role): Promise<string[]> {
  const found = await prisma.track.findMany({
    where: { id: { in: ids }, ...audibleBy(role) },
    select: { id: true },
  });
  const heard = new Set(found.map((track) => track.id));
  return [...new Set(ids)].filter((id) => heard.has(id));
}

const tooMany = {
  message: `Une playlist garde ${MAX_PLAYLIST_TRACKS} morceaux au plus. Crée-en une autre.`,
};

/**
 * Each person's liked tracks and playlists. Every query names the person: nobody changes
 * another's, and someone else's playlist answers like a missing one, unless its owner shared it:
 * then every member may open it and keep it in their library.
 */
export const collectionRoutes = new Elysia()
  .use(memberGuard)

  // shortcut: the 1,000 latest likes, paginate past that.
  .get("/likes", async ({ actor }): Promise<TrackCard[]> => {
    const likes = await prisma.trackLike.findMany({
      where: { userId: actor.id, track: audibleBy(actor.role) },
      orderBy: { createdAt: "desc" },
      take: 1000,
      include: { track: { include: CARD } },
    });
    return likes.map((like) => toCard(like.track));
  })

  // The heart beside every track: the ids alone, a few kB for a thousand likes.
  .get("/likes/ids", async ({ actor }): Promise<string[]> => {
    const likes = await prisma.trackLike.findMany({
      where: { userId: actor.id },
      select: { trackId: true },
    });
    return likes.map((like) => like.trackId);
  })

  .put("/likes/:trackId", async ({ actor, params, status }) => {
    const track = await heardTrack(params.trackId, actor.role);
    if (!track) return status(404, unavailable);
    await prisma.trackLike.upsert({
      where: { userId_trackId: { userId: actor.id, trackId: track.id } },
      create: { userId: actor.id, trackId: track.id },
      update: {},
    });
    return { liked: true as const };
  })

  .delete("/likes/:trackId", async ({ actor, params }) => {
    await prisma.trackLike.deleteMany({ where: { userId: actor.id, trackId: params.trackId } });
    return { liked: false as const };
  })

  // "Ajouter à une playlist": only their own take tracks.
  .get("/playlists", ({ actor }) => playlistRows(actor, { ownerId: actor.id }))

  // "Enregistrer dans": every playlist by name, and which ones already hold the track.
  .get("/playlists/holding/:trackId", async ({ actor, params }): Promise<PlaylistChoice[]> => {
    const playlists = await prisma.playlist.findMany({
      where: { ownerId: actor.id },
      orderBy: { name: "asc" },
      select: {
        id: true,
        name: true,
        entries: { where: { trackId: params.trackId }, select: { trackId: true }, take: 1 },
      },
    });
    return playlists.map(({ id, name, entries }) => ({ id, name, holds: entries.length > 0 }));
  })

  // shortcut: the limit is counted before the insert, two creations at once may pass it by one.
  .post("/playlists", async ({ actor, body, status }) => {
    const parsed = newPlaylistSchema.safeParse(body);
    if (!parsed.success) return status(400, badName);
    const { name, trackIds = [] } = parsed.data;
    if ((await prisma.playlist.count({ where: { ownerId: actor.id } })) >= MAX_PLAYLISTS) {
      return status(409, {
        message: `Tu as déjà ${MAX_PLAYLISTS} playlists. Supprimes-en une pour en créer une autre.`,
      });
    }
    const ids = await heardTracks(trackIds, actor.role);
    if (trackIds.length > 0 && ids.length === 0) return status(404, unavailable);
    const playlist = await prisma.playlist.create({
      data: {
        ownerId: actor.id,
        name,
        entries: { create: ids.map((trackId, index) => ({ trackId, position: index + 1 })) },
      },
    });
    return { id: playlist.id, name: playlist.name };
  })

  .get("/playlists/:id", async ({ actor, params, status }) => {
    const playlist = await prisma.playlist.findFirst({
      where: { id: params.id, ...readableBy(actor.id) },
      include: {
        cover: true,
        owner: { select: { name: true } },
        saves: { where: { userId: actor.id }, select: { userId: true } },
        entries: {
          where: { track: audibleBy(actor.role) },
          orderBy: [{ position: "asc" }, { addedAt: "asc" }],
          include: { track: { include: CARD } },
        },
      },
    });
    if (!playlist) return status(404, gone);
    const tracks = playlist.entries.map((entry) => toCard(entry.track));
    return {
      playlist: {
        id: playlist.id,
        name: playlist.name,
        trackCount: tracks.length,
        cover: imageView(playlist.cover),
        tone: playlist.tone,
        owner: playlist.ownerId === actor.id ? null : playlist.owner.name,
        shared: playlist.sharedAt !== null,
        saved: playlist.saves.length > 0,
      },
      tracks,
    } satisfies PlaylistPage;
  })

  // Sharing again puts it first on the others' home page.
  .put("/playlists/:id/share", async ({ actor, params, body, status }) => {
    const parsed = playlistShareSchema.safeParse(body);
    if (!parsed.success) return status(400, { message: "Choisis de partager ou non." });
    const { shared } = parsed.data;
    const mine = { id: params.id, ownerId: actor.id };
    if (shared) {
      const { count } = await prisma.playlist.updateMany({
        where: mine,
        data: { sharedAt: new Date() },
      });
      return count ? { shared } : status(404, gone);
    }
    // Stopping takes it out of every library that kept it: sharing again starts afresh.
    const [{ count }] = await prisma.$transaction([
      prisma.playlist.updateMany({ where: mine, data: { sharedAt: null } }),
      prisma.playlistSave.deleteMany({ where: { playlist: mine } }),
    ]);
    return count ? { shared } : status(404, gone);
  })

  // Someone else's shared playlist, in the listener's library.
  .put("/playlists/:id/save", async ({ actor, params, status }) => {
    const playlist = await prisma.playlist.findFirst({
      where: { id: params.id, sharedAt: { not: null }, ownerId: { not: actor.id } },
      select: { id: true },
    });
    if (!playlist) return status(404, { message: "Cette playlist n'est plus partagée." });
    await prisma.playlistSave.upsert({
      where: { userId_playlistId: { userId: actor.id, playlistId: playlist.id } },
      create: { userId: actor.id, playlistId: playlist.id },
      update: {},
    });
    return { saved: true as const };
  })

  .delete("/playlists/:id/save", async ({ actor, params }) => {
    await prisma.playlistSave.deleteMany({ where: { userId: actor.id, playlistId: params.id } });
    return { saved: false as const };
  })

  .patch("/playlists/:id", async ({ actor, params, body, status }) => {
    const parsed = playlistNameSchema.safeParse(body);
    if (!parsed.success) return status(400, badName);
    const { count } = await prisma.playlist.updateMany({
      where: { id: params.id, ownerId: actor.id },
      data: { name: parsed.data.name },
    });
    return count ? { ok: true as const } : status(404, gone);
  })

  // A tone of the brand, or none for the tracks' covers again.
  .put("/playlists/:id/cover", async ({ actor, params, body, status }) => {
    const parsed = playlistToneSchema.safeParse(body);
    if (!parsed.success) return status(400, { message: "Choisis une des couleurs proposées." });
    const look = await setLook(actor.id, params.id, parsed.data.tone, null);
    return look ?? status(404, gone);
  })

  // A picture of the listener's own, stored and counted in the quota like the admin's.
  .post(
    "/playlists/:id/cover/file",
    async ({ actor, params, request, status }) => {
      // Checked first, so nothing is stored for a playlist that is not theirs.
      if (!(await ownPlaylist(actor.id, params.id))) return status(404, gone);
      const look = await setLook(actor.id, params.id, null, await imageFromUpload(request));
      return look ?? status(404, gone);
    },
    { parse: "none" },
  )

  // Its tracks stay in the library: only the list and its own picture go.
  .delete("/playlists/:id", async ({ actor, params, status }) => {
    const playlist = await ownPlaylist(actor.id, params.id);
    const { count } = await prisma.playlist.deleteMany({
      where: { id: params.id, ownerId: actor.id },
    });
    if (!count) return status(404, gone);
    await deleteImage(playlist?.cover ?? null);
    return { ok: true as const };
  })

  // At the end, once: adding a track already there changes nothing and says so.
  // shortcut: two adds at the same instant may share a position (order then follows addedAt),
  // take the position under a lock if several members ever add to one playlist.
  // One track from its menu, or a selection: those already there stay where they are.
  .post("/playlists/:id/tracks", async ({ actor, params, body, status }) => {
    const parsed = playlistTracksSchema.safeParse(body);
    if (!parsed.success) return status(400, unavailable);
    const [playlist, ids] = await Promise.all([
      prisma.playlist.findFirst({
        where: { id: params.id, ownerId: actor.id },
        include: { _count: { select: { entries: true } } },
      }),
      heardTracks(parsed.data.trackIds, actor.role),
    ]);
    if (!playlist) return status(404, gone);
    if (ids.length === 0) return status(404, unavailable);
    const present = await prisma.playlistTrack.findMany({
      where: { playlistId: playlist.id, trackId: { in: ids } },
      select: { trackId: true },
    });
    const there = new Set(present.map((entry) => entry.trackId));
    const fresh = ids.filter((id) => !there.has(id));
    if (playlist._count.entries + fresh.length > MAX_PLAYLIST_TRACKS) {
      return status(409, tooMany);
    }
    const last = await prisma.playlistTrack.aggregate({
      where: { playlistId: playlist.id },
      _max: { position: true },
    });
    const start = (last._max.position ?? 0) + 1;
    const { count } = await prisma.playlistTrack.createMany({
      data: fresh.map((trackId, index) => ({
        playlistId: playlist.id,
        trackId,
        position: start + index,
      })),
      skipDuplicates: true,
    });
    return { added: count, name: playlist.name };
  })

  .delete("/playlists/:id/tracks", async ({ actor, params, body, status }) => {
    const parsed = playlistTracksSchema.safeParse(body);
    if (!parsed.success) return status(400, unavailable);
    const playlist = await prisma.playlist.findFirst({
      where: { id: params.id, ownerId: actor.id },
      select: { id: true },
    });
    if (!playlist) return status(404, gone);
    const { count } = await prisma.playlistTrack.deleteMany({
      where: { playlistId: playlist.id, trackId: { in: parsed.data.trackIds } },
    });
    return { removed: count };
  })

  // One step among the tracks the listener sees: one hidden in between does not hold it back.
  .post("/playlists/:id/tracks/:trackId/move", async ({ actor, params, body, status }) => {
    const parsed = genreMoveSchema.safeParse(body);
    if (!parsed.success) return status(400, { message: "Choisis vers le haut ou vers le bas." });
    return prisma.$transaction(async (db) => {
      const playlist = await db.playlist.findFirst({
        where: { id: params.id, ownerId: actor.id },
        select: { id: true },
      });
      if (!playlist) return status(404, gone);
      const entries = await db.playlistTrack.findMany({
        where: { playlistId: playlist.id, track: audibleBy(actor.role) },
        orderBy: [{ position: "asc" }, { addedAt: "asc" }],
        select: { trackId: true, position: true },
      });
      const from = entries.findIndex((entry) => entry.trackId === params.trackId);
      const moved = entries[from];
      if (!moved) return status(404, { message: "Ce morceau n'est plus dans la playlist." });
      const other = entries[from + (parsed.data.direction === "up" ? -1 : 1)];
      if (!other) return { ok: true as const };
      // Positions only grow on adding, so neighbours hold different ones: swapping is enough.
      const at = (trackId: string) => ({
        playlistId_trackId: { playlistId: playlist.id, trackId },
      });
      await db.playlistTrack.update({
        where: at(moved.trackId),
        data: { position: other.position },
      });
      await db.playlistTrack.update({
        where: at(other.trackId),
        data: { position: moved.position },
      });
      return { ok: true as const };
    });
  });
