import { sameRecording, type Recording } from "@ondify/shared";
import { MediaError, artistFromTags, type Tags } from "./media";
import { prisma } from "./services";

/** The track is already in the library: it stops there, saying which one it is. */
export class TwinError extends MediaError {}

/**
 * A ready track that is this same recording, met through a link: the same song pasted from
 * another platform, or a file of a song that came by a link. Two files sent by hand are only
 * twins when identical (their fingerprint): two takes of one AI song often share a title.
 */
export async function findTwin(trackId: string, recording: Recording, fromLink: boolean) {
  if (!recording.artist || recording.durationMs === null) return null;
  const near = await prisma.track.findMany({
    where: {
      id: { not: trackId },
      status: "READY",
      durationMs: { gte: recording.durationMs - 2000, lte: recording.durationMs + 2000 },
      ...(fromLink ? {} : { sourceUrl: { not: null } }),
    },
    select: {
      id: true,
      title: true,
      durationMs: true,
      tags: true,
      artist: { select: { name: true } },
    },
  });
  return (
    near.find((track) =>
      sameRecording(recording, {
        title: track.title,
        durationMs: track.durationMs,
        artist: track.artist?.name ?? artistFromTags((track.tags ?? {}) as Tags),
      }),
    ) ?? null
  );
}

/** The lists a twin was pasted with (their categories) get the track already there instead. */
export async function handOver(trackId: string, twinId: string): Promise<void> {
  const lists = await prisma.category.findMany({
    where: { sourceUrl: { not: null }, tracks: { some: { id: trackId } } },
    select: { id: true },
  });
  if (lists.length > 0) {
    await prisma.track.update({ where: { id: twinId }, data: { categories: { connect: lists } } });
  }
}
