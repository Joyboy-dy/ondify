import { Elysia } from "elysia";
import {
  ADMIN_PAGE_SIZE,
  MAX_UPLOAD_BYTES,
  FORMAT_NAMES,
  ReclipError,
  audioFormatOf,
  callReclip,
  clampPage,
  formatBytes,
  linkImportSchema,
  listQuerySchema,
  nameKey,
  readReclip,
  reclipProbeSchema,
  roomLeft,
  titleFromFileName,
  trackPatchSchema,
  type ImportResponse,
  type ImportsPage,
  type LinkImportResponse,
  type ReclipProbe,
} from "@ondify/shared";
import { isTaken, prisma } from "../db";
import { getEnv } from "../env";
import { incomingKey } from "../storage";
import { aiCategory } from "../categories";
import { artistTracks, coverFromLink, listKey } from "../link-list";
import { removeTrack, reserveTrack, storeUpload, toImportRow, forImportRow } from "../tracks";
import { getUsage } from "../usage";
import { adminGuard } from "./guard";

/** When each link import held back by the worker's pause (apps/worker/src/fetch-link.ts) resumes. */
async function resumeTimes(): Promise<Map<string, Date>> {
  const jobs = await prisma.$queryRaw<{ trackId: string; runAt: Date }[]>`
    select payload->>'trackId' as "trackId", "runAt" from job
    where kind = 'fetch-link' and status = 'PENDING' and "runAt" > now()`;
  return new Map(jobs.map((job) => [job.trackId, job.runAt]));
}

export const importRoutes = new Elysia({ prefix: "/admin" })
  .use(adminGuard)

  // A file still uploading is shown by the tab that sends it, with its progress.
  .get("/imports", async ({ query }): Promise<ImportsPage> => {
    const where = { status: { not: "UPLOADING" as const } };
    const total = await prisma.track.count({ where });
    const page = clampPage(listQuerySchema.parse(query).page ?? 1, total);
    const tracks = await prisma.track.findMany({
      where,
      orderBy: [{ createdAt: "desc" }, { id: "desc" }],
      skip: (page - 1) * ADMIN_PAGE_SIZE,
      take: ADMIN_PAGE_SIZE,
      include: forImportRow,
    });
    const { RECLIP_URL, RECLIP_API_KEY } = getEnv();
    const waits = tracks.some((track) => track.status === "DOWNLOADING")
      ? await resumeTimes()
      : new Map<string, Date>();
    return {
      rows: tracks.map((track) => toImportRow(track, waits.get(track.id))),
      total,
      page,
      pageSize: ADMIN_PAGE_SIZE,
      usage: await getUsage(),
      failed: await prisma.track.count({ where: { status: "FAILED" } }),
      linkImport: RECLIP_URL !== "" && RECLIP_API_KEY !== "",
    };
  })

  // The broom: every failed import goes, with whatever it had stored.
  .delete("/imports/failed", async () => {
    const failed = await prisma.track.findMany({ where: { status: "FAILED" } });
    for (const track of failed) await removeTrack(track);
    return { removed: failed.length };
  })

  // Reclip reads what the link points at; the worker then downloads each track ("fetch-link").
  .post("/imports/link", async ({ actor, body, status }) => {
    const { RECLIP_URL, RECLIP_API_KEY } = getEnv();
    if (!RECLIP_URL || !RECLIP_API_KEY) {
      return status(503, { message: "L'import par lien n'est pas activé sur ce serveur." });
    }
    const parsed = linkImportSchema.safeParse(body);
    if (!parsed.success) {
      return status(400, {
        message:
          "Colle l'adresse complète d'un morceau, d'un album, d'une playlist ou d'un artiste.",
      });
    }
    const { url } = parsed.data;
    let artist;
    try {
      artist = await artistTracks(url);
    } catch (error) {
      console.warn("An artist page could not be read", error);
      return status(502, {
        message: "La page de cet artiste ne répond pas. Réessaie dans un instant.",
      });
    }
    let probe: ReclipProbe;
    try {
      probe = artist
        ? { kind: "playlist", ...artist }
        : await readReclip(
            await callReclip(RECLIP_URL, RECLIP_API_KEY, "/probe", { body: { url } }),
            reclipProbeSchema,
          );
    } catch (error) {
      const reclip = error instanceof ReclipError ? error : new ReclipError("internal");
      return status(reclip.passing ? 502 : 422, { message: reclip.message });
    }

    const entries =
      probe.kind === "video"
        ? [{ url, title: probe.title, item: null }]
        : probe.entries.map((entry) => ({
            url: entry.url,
            title: entry.title ?? null,
            item: entry.playlist_item ?? null,
          }));
    // A list (a playlist, an album) also becomes a category of the library, seen by every
    // listener; pasting it again fills the same category with what it lacks. An artist's tracks
    // already gather on the artist's page.
    const listUrl = probe.kind === "playlist" && !artist ? listKey(url) : null;
    const listName = probe.title.trim().slice(0, 40) || "Import";
    const imported = await prisma.track.findMany({
      where: { sourceUrl: { in: entries.map((entry) => entry.url) } },
    });
    const from = (entry: (typeof entries)[number]) =>
      imported.filter((track) => track.sourceUrl === entry.url && track.sourceItem === entry.item);
    // A link whose import failed is tried again; any other one is already in the library.
    const fresh = entries.filter((entry) =>
      from(entry).every((track) => track.status === "FAILED"),
    );
    for (const failed of fresh.flatMap(from)) await removeTrack(failed);

    const { rows, category } = await prisma.$transaction(async (tx) => {
      const created = [];
      const made = new Map<(typeof entries)[number], string>();
      for (const entry of fresh) {
        const title = entry.title?.trim() || "Morceau sans titre";
        const track = await tx.track.create({
          data: {
            status: "DOWNLOADING",
            title,
            originalName: title,
            sourceFormat: "m4a",
            sourceBytes: 0n,
            storedBytes: 0n,
            sourceUrl: entry.url,
            sourceItem: entry.item,
            createdById: actor.id,
          },
          include: forImportRow,
        });
        await tx.job.create({ data: { kind: "fetch-link", payload: { trackId: track.id } } });
        created.push(toImportRow(track));
        made.set(entry, track.id);
      }
      const ids = entries
        .map((entry) => made.get(entry) ?? from(entry).find((t) => t.status !== "FAILED")?.id)
        .filter((id): id is string => id !== undefined);
      // An empty list makes no category.
      if (!listUrl || ids.length === 0) return { rows: created, category: null };

      // The category of this link, else the one of the same name (which takes the link), else
      // a new one.
      const tracks = { connect: ids.map((id) => ({ id })) };
      const known =
        (await tx.category.findUnique({
          where: { sourceUrl: listUrl },
          select: { id: true, sourceUrl: true },
        })) ??
        (await tx.category.findUnique({
          where: { nameKey: nameKey(listName) },
          select: { id: true, sourceUrl: true },
        }));
      const list = known
        ? await tx.category.update({
            where: { id: known.id },
            data: {
              tracks,
              ...(!known.sourceUrl && { sourceUrl: listUrl }),
            },
            select: { id: true, name: true },
          })
        : await tx.category.create({
            data: { name: listName, nameKey: nameKey(listName), sourceUrl: listUrl, tracks },
            select: { id: true, name: true },
          });
      return { rows: created, category: { ...list, created: !known } };
    });
    // Only for a new category: one pasted again keeps the cover chosen since in the admin.
    if (category?.created && listUrl) {
      void coverFromLink(category.id, listUrl).catch((error: unknown) =>
        console.warn("The cover of a pasted list was not copied", error),
      );
    }
    return {
      title: probe.title,
      rows,
      known: entries.length - fresh.length,
      category,
    } satisfies LinkImportResponse;
  })

  // The file is the raw body (no form encoding), so it streams to storage without being held in
  // memory. Its name and size come in headers.
  .post(
    "/imports",
    async ({ actor, request, status }) => {
      const name = decodeURIComponent(request.headers.get("x-file-name") ?? "").trim();
      const size = Number(request.headers.get("x-file-size"));
      const format = audioFormatOf(name);
      if (!format) {
        return status(415, {
          message: `Ce format n'est pas pris. Envoie un fichier audio : ${FORMAT_NAMES}.`,
        });
      }
      if (!Number.isSafeInteger(size) || size <= 0 || !request.body) {
        return status(400, { message: "Ce fichier est vide." });
      }
      if (size > MAX_UPLOAD_BYTES) {
        return status(413, {
          message: `Ce fichier dépasse ${formatBytes(MAX_UPLOAD_BYTES)}, la taille maximale d'un import.`,
        });
      }

      const reserved = await reserveTrack(
        {
          title: titleFromFileName(name),
          originalName: name,
          sourceFormat: format,
          createdById: actor.id,
        },
        size,
      );
      if ("usage" in reserved) {
        return status(413, {
          message: `Refusé : ${roomLeft(reserved.usage)}`,
          usage: reserved.usage,
        });
      }
      const { track } = reserved;

      let fingerprint: string;
      try {
        const stored = await storeUpload(request.body, incomingKey(track.id), size);
        if (stored.bytes !== size) throw new Error("The upload ended early.");
        fingerprint = stored.fingerprint;
      } catch {
        await removeTrack(track);
        return status(400, { message: "L'envoi s'est interrompu. Réessaie." });
      }

      const existing = await prisma.track.findUnique({ where: { fingerprint } });
      if (existing && existing.status !== "FAILED") {
        await removeTrack(track);
        return { outcome: "duplicate", title: existing.title } satisfies ImportResponse;
      }
      if (existing) await removeTrack(existing);

      try {
        const ready = await prisma.$transaction(async (tx) => {
          await tx.job.create({ data: { kind: "process-track", payload: { trackId: track.id } } });
          return tx.track.update({
            where: { id: track.id },
            data: { fingerprint, status: "PROCESSING" },
            include: forImportRow,
          });
        });
        return { outcome: "accepted", row: toImportRow(ready) } satisfies ImportResponse;
      } catch (error) {
        await removeTrack(track);
        // Unique constraint: the same file finished uploading a moment earlier.
        if (!isTaken(error)) throw error;
        const winner = await prisma.track.findUnique({ where: { fingerprint } });
        return {
          outcome: "duplicate",
          title: winner?.title ?? track.title,
        } satisfies ImportResponse;
      }
    },
    { parse: "none" },
  )

  .patch("/tracks/:id", async ({ params, body, status }) => {
    const parsed = trackPatchSchema.safeParse(body);
    if (!parsed.success) return status(400, { message: "Cette modification n'est pas valide." });
    const ai = { id: await aiCategory() };
    const updated = await prisma.track
      .update({
        where: { id: params.id },
        data: { categories: parsed.data.isAi ? { connect: ai } : { disconnect: ai } },
      })
      .catch(() => null);
    if (!updated) return status(404, { message: "Ce morceau n'existe plus." });
    return { ok: true as const };
  })

  .delete("/tracks/:id", async ({ params, status }) => {
    const track = await prisma.track.findUnique({ where: { id: params.id } });
    if (!track) return status(404, { message: "Ce morceau n'existe plus." });
    if (track.status === "UPLOADING") {
      return status(409, { message: "Attends la fin de l'envoi pour le retirer." });
    }
    await removeTrack(track);
    return { ok: true as const };
  });
