import { Elysia } from "elysia";
import {
  MAX_UPLOAD_BYTES,
  FORMAT_NAMES,
  audioFormatOf,
  formatBytes,
  roomLeft,
  titleFromFileName,
  trackPatchSchema,
  type ImportResponse,
  type ImportsPage,
} from "@ondify/shared";
import { isTaken, prisma } from "../db";
import { incomingKey } from "../storage";
import { aiCategory } from "../categories";
import { removeTrack, reserveTrack, storeUpload, toImportRow, withAiFlag } from "../tracks";
import { getUsage } from "../usage";
import { adminGuard } from "./guard";

export const importRoutes = new Elysia({ prefix: "/admin" })
  .use(adminGuard)

  // A file still uploading is shown by the tab that sends it, with its progress.
  .get("/imports", async (): Promise<ImportsPage> => {
    const tracks = await prisma.track.findMany({
      where: { status: { not: "UPLOADING" } },
      orderBy: { createdAt: "desc" },
      take: 100,
      include: withAiFlag,
    });
    return { rows: tracks.map(toImportRow), usage: await getUsage() };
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
            include: withAiFlag,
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
