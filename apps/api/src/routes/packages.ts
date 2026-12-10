import { Elysia } from "elysia";
import {
  MAX_UPLOAD_BYTES,
  packageKeySchema,
  packageManifestSchema,
  roomLeft,
} from "@ondify/shared";
import { catalogPackage } from "../catalog-export";
import { applyPackage, missingFromPackage, planPackage } from "../catalog-package";
import { s3 } from "../storage";
import { storeUpload } from "../tracks";
import { getUsage } from "../usage";
import { adminGuard } from "./guard";

const BROKEN = "Ce fichier n'est pas un paquet Ondify complet. Refais l'export puis réessaie.";

/**
 * « Paquets Ondify »: the export streams the catalogue as a download. For an import, the page
 * reads the package in the browser, sends each file it holds on its own (a whole package can
 * pass the size a proxy lets through), then the catalogue.
 */
export const packageRoutes = new Elysia({ prefix: "/admin/packages" })
  .use(adminGuard)
  .onBeforeHandle(({ actor, status }) => {
    if (actor.role !== "superadmin") {
      return status(403, { message: "Seul le propriétaire importe des paquets." });
    }
  })

  // The download: a copy of the catalogue to keep, or to import on another server.
  .get("/export", async () => {
    const pack = await catalogPackage();
    return new Response(pack.stream, {
      headers: {
        "content-type": "application/octet-stream",
        "content-length": String(pack.bytes),
        "content-disposition": `attachment; filename="${pack.name}"`,
        "cache-control": "no-store",
      },
    });
  })

  .post("/plan", async ({ body, status }) => {
    const parsed = packageManifestSchema.safeParse(body);
    if (!parsed.success || missingFromPackage(parsed.data).length > 0) {
      return status(400, { message: BROKEN });
    }
    const plan = await planPackage(parsed.data);
    const usage = await getUsage();
    if (usage.usedBytes + plan.bytes > usage.quotaBytes) {
      return status(413, {
        message: `Ce paquet ne tient pas dans le quota : ${roomLeft(usage)}. Augmente le quota dans Stockage, puis réessaie.`,
      });
    }
    return plan;
  })

  // One file of the package. A file already stored is left as it is, so a stopped import resumes.
  .put(
    "/files",
    async ({ query, request, status }) => {
      const key = packageKeySchema.safeParse(query.key);
      const size = Number(request.headers.get("x-file-size"));
      if (
        !key.success ||
        !Number.isSafeInteger(size) ||
        size < 0 ||
        size > MAX_UPLOAD_BYTES ||
        !request.body
      ) {
        return status(400, { message: BROKEN });
      }
      if (await s3.file(key.data).exists()) return { stored: false };
      const { bytes } = await storeUpload(request.body, key.data, size).catch(async (error) => {
        await s3.delete(key.data).catch(() => undefined);
        throw error;
      });
      if (bytes !== size) {
        await s3.delete(key.data);
        return status(400, { message: BROKEN });
      }
      return { stored: true };
    },
    { parse: "none" },
  )

  .post("/apply", async ({ actor, body, status }) => {
    const parsed = packageManifestSchema.safeParse(body);
    if (!parsed.success) return status(400, { message: BROKEN });
    const plan = await planPackage(parsed.data);
    if (plan.missing.length > 0) {
      return status(409, { message: "Des fichiers du paquet manquent encore. Relance l'import." });
    }
    return applyPackage(parsed.data, actor.id);
  });
