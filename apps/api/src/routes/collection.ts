import { Elysia } from "elysia";
import {
  MAX_PLAYLISTS,
  MAX_PLAYLIST_TRACKS,
  genreMoveSchema,
  newPlaylistSchema,
  playlistNameSchema,
  playlistTrackSchema,
  type PlaylistChoice,
  type PlaylistPage,
  type PlaylistRow,
  type Role,
  type TrackCard,
} from "@ondify/shared";
import { CARD, audibleBy, toCard } from "../cards";
import { isTaken, prisma } from "../db";
import { imageView } from "../images";
import { memberGuard } from "./guard";

const gone = { message: "Cette playlist n'existe plus." };
const badName = { message: "Donne-lui un nom de 60 caractères au plus." };
const unavailable = { message: "Ce morceau n'est plus disponible." };

/** The listener's playlists by name (all, the first `take`, or those `ids`), each with its first
 *  four covers for its mosaic. */
export async function playlistRows(
  ownerId: string,
  role: Role,
  { ids, take }: { ids?: string[]; take?: number } = {},
): Promise<PlaylistRow[]> {
  const heard = { track: audibleBy(role) };
  const playlists = await prisma.playlist.findMany({
    where: { ownerId, ...(ids ? { id: { in: ids } } : {}) },
    orderBy: { name: "asc" },
    take,
    include: {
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
  }));
}

export const likedCount = (userId: string, role: Role) =>
  prisma.trackLike.count({ where: { userId, track: audibleBy(role) } });

/** A track the listener may hear, or null. */
const heardTrack = (id: string, role: Role) =>
  prisma.track.findFirst({ where: { id, ...audibleBy(role) }, select: { id: true } });

/**
 * Each person's liked tracks and playlists. Every query names the person: nobody reads or
 * changes another's, and someone else's playlist answers like a missing one.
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

  .get("/playlists", ({ actor }) => playlistRows(actor.id, actor.role))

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
    const { name, trackId } = parsed.data;
    if ((await prisma.playlist.count({ where: { ownerId: actor.id } })) >= MAX_PLAYLISTS) {
      return status(409, {
        message: `Tu as déjà ${MAX_PLAYLISTS} playlists. Supprimes-en une pour en créer une autre.`,
      });
    }
    const track = trackId ? await heardTrack(trackId, actor.role) : null;
    if (trackId && !track) return status(404, unavailable);
    const playlist = await prisma.playlist.create({
      data: {
        ownerId: actor.id,
        name,
        entries: track ? { create: { trackId: track.id, position: 1 } } : undefined,
      },
    });
    return { id: playlist.id, name: playlist.name };
  })

  .get("/playlists/:id", async ({ actor, params, status }) => {
    const playlist = await prisma.playlist.findFirst({
      where: { id: params.id, ownerId: actor.id },
      include: {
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
      playlist: { id: playlist.id, name: playlist.name, trackCount: tracks.length },
      tracks,
    } satisfies PlaylistPage;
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

  // Its tracks stay in the library: only the list goes.
  .delete("/playlists/:id", async ({ actor, params, status }) => {
    const { count } = await prisma.playlist.deleteMany({
      where: { id: params.id, ownerId: actor.id },
    });
    return count ? { ok: true as const } : status(404, gone);
  })

  // At the end, once: adding a track already there changes nothing and says so.
  // shortcut: two adds at the same instant may share a position (order then follows addedAt),
  // take the position under a lock if playlists become shared.
  .post("/playlists/:id/tracks", async ({ actor, params, body, status }) => {
    const parsed = playlistTrackSchema.safeParse(body);
    if (!parsed.success) return status(400, unavailable);
    const [playlist, track] = await Promise.all([
      prisma.playlist.findFirst({
        where: { id: params.id, ownerId: actor.id },
        include: { _count: { select: { entries: true } } },
      }),
      heardTrack(parsed.data.trackId, actor.role),
    ]);
    if (!playlist) return status(404, gone);
    if (!track) return status(404, unavailable);
    if (playlist._count.entries >= MAX_PLAYLIST_TRACKS) {
      return status(409, {
        message: `Une playlist garde ${MAX_PLAYLIST_TRACKS} morceaux au plus. Crée-en une autre.`,
      });
    }
    const last = await prisma.playlistTrack.aggregate({
      where: { playlistId: playlist.id },
      _max: { position: true },
    });
    const added = await prisma.playlistTrack
      .create({
        data: {
          playlistId: playlist.id,
          trackId: track.id,
          position: (last._max.position ?? 0) + 1,
        },
      })
      .then(() => true)
      .catch((error: unknown) => {
        if (isTaken(error)) return false;
        throw error;
      });
    return { added, name: playlist.name };
  })

  .delete("/playlists/:id/tracks/:trackId", async ({ actor, params, status }) => {
    const playlist = await prisma.playlist.findFirst({
      where: { id: params.id, ownerId: actor.id },
      select: { id: true },
    });
    if (!playlist) return status(404, gone);
    await prisma.playlistTrack.deleteMany({
      where: { playlistId: playlist.id, trackId: params.trackId },
    });
    return { ok: true as const };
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
