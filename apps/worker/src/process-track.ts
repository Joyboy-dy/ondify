import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import {
  artistFromTags,
  genreFromTag,
  MediaError,
  convertToAac,
  extractCover,
  keepsItsAudio,
  probe,
  rewrapsItsAudio,
  type Tags,
} from "./media";
import { describeFromLink } from "./link-artist";
import { incomingKey, prisma, s3 } from "./services";
import { TwinError, findTwin, handOver } from "./twins";

/** Copies a stored file to disk without holding it in memory (originals can weigh 2 GB). */
async function download(key: string, path: string): Promise<void> {
  const sink = Bun.file(path).writer();
  for await (const chunk of s3.file(key).stream()) sink.write(chunk);
  await sink.end();
}

/** Once a track is ready: its original goes, and a track from a link describes itself. */
async function settle(trackId: string, describe: boolean, tags: Tags): Promise<void> {
  await s3.delete(incomingKey(trackId));
  // The track plays already: a description that fails is left to the admin.
  if (describe) {
    await describeFromLink(trackId, tags).catch((error) =>
      console.warn(`Could not describe track ${trackId} from its link`, error),
    );
  }
}

/**
 * An imported file becomes a playable track: converted to AAC unless it is MP3 or AAC, its
 * cover and tags read, the original deleted. Safe to run again after a crash.
 */
export async function processTrack(trackId: string): Promise<void> {
  const track = await prisma.track.findUnique({ where: { id: trackId } });
  // Run again after a stop that came just as the track got ready: what follows may be missing.
  // A licence says the link already described the track; the admin's later choices stay.
  if (track?.status === "READY") {
    const describe = track.sourceUrl !== null && track.license === null;
    await settle(track.id, describe, (track.tags ?? {}) as Tags);
  }
  if (track?.status !== "PROCESSING") return;

  const dir = await mkdtemp(join(tmpdir(), "ondify-"));
  try {
    const source = join(dir, `source.${track.sourceFormat}`);
    await download(incomingKey(track.id), source);
    const info = await probe(source);
    if (!info.codec) throw new MediaError("No audio stream.");
    const recording = {
      title: info.tags.title ?? track.title,
      artist: artistFromTags(info.tags),
      durationMs: info.durationMs,
    };
    const twin = await findTwin(track.id, recording, track.sourceUrl !== null);
    if (twin) {
      await handOver(track.id, twin.id);
      throw new TwinError(`Déjà dans la bibliothèque : ${twin.title}`);
    }

    let audioPath = source;
    let audioFormat = info.codec === "mp3" ? "mp3" : "aac";
    if (!keepsItsAudio(track.sourceFormat, info.codec, info.film)) {
      audioPath = join(dir, "audio.m4a");
      audioFormat = "aac";
      let shown = 0;
      let lastWrite = 0;
      await convertToAac(
        source,
        audioPath,
        info.durationMs,
        (percent) => {
          if (percent === shown || Date.now() - lastWrite < 1000) return;
          shown = percent;
          lastWrite = Date.now();
          prisma.track
            .update({ where: { id: track.id }, data: { progress: percent } })
            .catch(() => {});
        },
        rewrapsItsAudio(track.sourceFormat, info.codec, info.film),
      );
    }
    const audioKey = `audio/${track.id}.${audioFormat === "mp3" ? "mp3" : "m4a"}`;
    const audioBytes = Bun.file(audioPath).size;
    await s3.write(audioKey, Bun.file(audioPath), {
      type: audioFormat === "mp3" ? "audio/mpeg" : "audio/mp4",
    });

    let cover: { id: string; key: string } | null = null;
    if (info.cover) {
      // A broken cover picture must not cost the track: it simply has none.
      const picture = await extractCover(source, dir, info.cover).catch(() => null);
      if (picture) {
        const key = `covers/${track.id}.${picture.extension}`;
        const bytes = BigInt(Bun.file(picture.path).size);
        await s3.write(key, Bun.file(picture.path), { type: picture.type });
        // Keyed by the track: running again after a crash reuses the same row.
        cover = await prisma.image.upsert({
          where: { key },
          create: { key, contentType: picture.type, bytes, source: "EMBEDDED" },
          update: { contentType: picture.type, bytes },
          select: { id: true, key: true },
        });
      }
    }

    // A genre chosen in the admin wins over the file's tag.
    const genre = track.genreId
      ? null
      : genreFromTag(
          info.tags.genre,
          await prisma.genre.findMany({ select: { id: true, name: true } }),
        );

    // Ready and its next job in one write: a stop between the two would leave a track that
    // nothing completes, since running this again finds it ready and stops.
    const ready = await prisma.$transaction(async (tx) => {
      // The admin may have removed the track while it was converted.
      const { count } = await tx.track.updateMany({
        where: { id: track.id, status: "PROCESSING" },
        data: {
          status: "READY",
          title: info.tags.title ?? track.title,
          tags: info.tags,
          durationMs: info.durationMs,
          audioKey,
          audioFormat,
          audioBytes: BigInt(audioBytes),
          coverId: cover?.id ?? null,
          genreId: track.genreId ?? genre?.id ?? null,
          storedBytes: BigInt(audioBytes),
          progress: 100,
          error: null,
        },
      });
      // Cover, genre and lyrics the file lacks come next, from open sources, with their own tries.
      if (count > 0) {
        await tx.job.create({ data: { kind: "complete-track", payload: { trackId: track.id } } });
      }
      return count > 0;
    });
    if (!ready) {
      await s3.delete(audioKey);
      if (cover) {
        await s3.delete(cover.key);
        await prisma.image.delete({ where: { id: cover.id } });
      }
      return;
    }
    await settle(track.id, track.sourceUrl !== null, info.tags);
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
}

/** After the last try: the track says why, and its original stops counting in the quota. */
export async function markTrackFailed(trackId: string, error: unknown): Promise<void> {
  const message =
    error instanceof TwinError
      ? error.message
      : error instanceof MediaError
        ? "Ce fichier est abîmé ou ne contient pas de son lisible."
        : "La conversion a échoué plusieurs fois. Retire le fichier puis réessaie.";
  const { count } = await prisma.track.updateMany({
    where: { id: trackId, status: "PROCESSING" },
    data: { status: "FAILED", error: message, storedBytes: 0n, progress: 0 },
  });
  if (count > 0) await s3.delete(incomingKey(trackId)).catch(() => {});
}
