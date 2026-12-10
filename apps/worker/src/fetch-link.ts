import { reserveRoom } from "@ondify/db";
import {
  ReclipError,
  audioFormatOf,
  callReclip,
  readReclip,
  reclipJobSchema,
  roomLeft,
  type ReclipJob,
} from "@ondify/shared";
import { env } from "./env";
import { trackPayload } from "./jobs";
import { incomingKey, prisma, s3 } from "./services";
import { handOver } from "./twins";

/** A link that cannot be imported: retrying will not help, and the message is for the admin. */
export class LinkError extends Error {}

const POLL_MS = 2000;
/** Longer than Reclip's own limit on a job, so its answer comes first. */
const WAIT_MS = 30 * 60 * 1000;

const reclip = (path: string, options?: Parameters<typeof callReclip>[3]) =>
  callReclip(env.RECLIP_URL, env.RECLIP_API_KEY, path, options);

/** The platform behind Reclip asks to slow down: every download should wait, not only this one. */
export const asksToWait = (error: unknown) =>
  error instanceof ReclipError && (error.code === "bot_check" || error.code === "rate_limited");

/** Reclip's final errors stop the import; the others are tried again later. */
const settle = (error: unknown): unknown =>
  error instanceof ReclipError && !error.passing ? new LinkError(error.message) : error;

/**
 * Why the link imports wait, in the import list; the page adds when they resume. Reclip's bot
 * check is YouTube's "confirm you're not a bot", where it finds the sound of a Spotify link.
 */
const waitNote = (error: unknown) =>
  error instanceof ReclipError && error.code === "bot_check"
    ? "YouTube bloque un moment les téléchargements."
    : "La plateforme freine un moment les téléchargements.";

/** The platform asks to wait: every link import still to try waits `ms` too, and says why. */
export async function pauseLinks(ms: number, error: unknown): Promise<void> {
  const until = new Date(Date.now() + ms);
  const waiting = { kind: "fetch-link", status: "PENDING" as const };
  await prisma.$transaction(async (tx) => {
    const jobs = await tx.job.findMany({ where: waiting, select: { payload: true } });
    await tx.job.updateMany({
      where: { ...waiting, runAt: { lt: until } },
      data: { runAt: until },
    });
    const ids = jobs.flatMap(({ payload }) => {
      const parsed = trackPayload.safeParse(payload);
      return parsed.success ? [parsed.data.trackId] : [];
    });
    await tx.track.updateMany({
      where: { id: { in: ids }, status: "DOWNLOADING" },
      data: { error: waitNote(error) },
    });
  });
}

/** A download went through after a pause: the imports still waiting lose their note. */
export const resumeLinks = () =>
  prisma.track.updateMany({
    where: { status: "DOWNLOADING", error: { not: null } },
    data: { error: null },
  });

/** Waits for Reclip's job, showing its progress. Null when the admin removed the track. */
async function waitForJob(id: string, trackId: string): Promise<ReclipJob | null> {
  const until = Date.now() + WAIT_MS;
  while (Date.now() < until) {
    const job = await readReclip(await reclip(`/jobs/${id}`), reclipJobSchema);
    if (job.state === "done") return job;
    if (job.state === "failed" || job.state === "cancelled") {
      throw new ReclipError(job.error?.code ?? job.state);
    }
    if (job.state === "expired") throw new ReclipError("interrupted");
    const { count } = await prisma.track.updateMany({
      where: { id: trackId, status: "DOWNLOADING" },
      data: { progress: Math.floor(job.progress ?? 0) },
    });
    if (count === 0) return null;
    await Bun.sleep(POLL_MS);
  }
  throw new Error("Reclip did not finish the job in time.");
}

/** Copies Reclip's file into storage, as an upload would land, and queues its processing. */
async function store(trackId: string, job: ReclipJob): Promise<void> {
  const file = await reclip(`/jobs/${job.id}/file`, { timeoutMs: 10 * 60 * 1000 });
  if (!file.ok || !file.body) throw new Error(`Reclip answered ${file.status} for the file.`);
  const size = Number(file.headers.get("content-length")) || job.size || 0;
  const reserved = await reserveRoom(prisma, size, (tx) =>
    tx.track.updateMany({
      where: { id: trackId, status: "DOWNLOADING" },
      data: { sourceBytes: BigInt(size), storedBytes: BigInt(size) },
    }),
  );
  if ("usage" in reserved || reserved.taken.count === 0 || size <= 0) {
    await file.body.cancel();
    if ("usage" in reserved) throw new LinkError(`Refusé : ${roomLeft(reserved.usage)}`);
    if (size <= 0) throw new Error("Reclip gave no file size.");
    return;
  }

  const key = incomingKey(trackId);
  await s3.write(key, file);
  const hasher = new Bun.CryptoHasher("sha256");
  let bytes = 0;
  for await (const chunk of s3.file(key).stream()) {
    hasher.update(chunk);
    bytes += chunk.byteLength;
  }
  if (bytes !== size) throw new Error(`Got ${bytes} bytes of ${size}.`);
  const fingerprint = hasher.digest("hex");

  const twin = await prisma.track.findUnique({ where: { fingerprint } });
  if (twin && twin.status !== "FAILED") {
    await handOver(trackId, twin.id);
    throw new LinkError(`Déjà dans la bibliothèque : ${twin.title}`);
  }
  if (twin) await prisma.track.update({ where: { id: twin.id }, data: { fingerprint: null } });

  const queued = await prisma.$transaction(async (tx) => {
    const { count } = await tx.track.updateMany({
      where: { id: trackId, status: "DOWNLOADING" },
      data: {
        status: "PROCESSING",
        error: null,
        fingerprint,
        sourceFormat: audioFormatOf(job.filename ?? "") ?? "m4a",
        progress: 0,
      },
    });
    if (count > 0) await tx.job.create({ data: { kind: "process-track", payload: { trackId } } });
    return count > 0;
  });
  if (!queued) await s3.delete(key);
}

/**
 * A pasted link becomes an import: Reclip downloads the track (an M4A with the platform's
 * tags and cover), then it is processed like a file sent from the computer.
 */
export async function fetchLink(trackId: string): Promise<void> {
  const track = await prisma.track.findUnique({ where: { id: trackId } });
  if (!track || track.status !== "DOWNLOADING" || !track.sourceUrl) return;
  if (!env.RECLIP_URL || !env.RECLIP_API_KEY) {
    throw new LinkError("L'import par lien n'est plus activé sur ce serveur.");
  }
  // A try cut off after its reservation gives the room back first; the note of an earlier pause
  // goes until this try says otherwise.
  if (track.storedBytes > 0n || track.error) {
    await prisma.track.update({ where: { id: trackId }, data: { storedBytes: 0n, error: null } });
  }

  let job: ReclipJob;
  try {
    const request = {
      url: track.sourceUrl,
      format: "m4a",
      strip_metadata: false,
      ...(track.sourceItem === null ? {} : { playlist_item: track.sourceItem }),
    };
    job = await readReclip(await reclip("/jobs", { body: request }), reclipJobSchema);
  } catch (error) {
    throw settle(error);
  }
  try {
    const done = await waitForJob(job.id, trackId);
    if (done) await store(trackId, done);
  } catch (error) {
    throw settle(error);
  } finally {
    // Reclip keeps files for hours: Ondify has its copy now, or wants none.
    await reclip(`/jobs/${job.id}`, { method: "DELETE" }).catch(() => {});
  }
}

/** After the last try: the track says why, and stops counting in the quota. */
export async function markLinkFailed(trackId: string, error: unknown): Promise<void> {
  const message =
    error instanceof LinkError
      ? error.message
      : asksToWait(error)
        ? "Les téléchargements sont restés bloqués plus d'un jour. Colle le lien à nouveau pour réessayer."
        : "Le téléchargement a échoué plusieurs fois. Colle le lien à nouveau pour réessayer.";
  const { count } = await prisma.track.updateMany({
    where: { id: trackId, status: "DOWNLOADING" },
    data: { status: "FAILED", error: message, storedBytes: 0n, progress: 0 },
  });
  if (count > 0) await s3.delete(incomingKey(trackId)).catch(() => {});
}
