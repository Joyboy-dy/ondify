import { Elysia } from "elysia";
import { MAX_UPLOAD_BYTES } from "@ondify/shared";
import { auth } from "./auth";
import { getEnv } from "./env";
import { ImageError } from "./images";
import { announceOwnerSetup } from "./owner";
import { adminRoutes } from "./routes/admin";
import { artistRoutes } from "./routes/artists";
import { collectionRoutes } from "./routes/collection";
import { genreRoutes } from "./routes/genres";
import { imageRoutes } from "./routes/images";
import { showcaseRoutes } from "./routes/showcase";
import { faceRoutes } from "./routes/faces";
import { importRoutes } from "./routes/imports";
import { packageRoutes } from "./routes/packages";
import { libraryRoutes } from "./routes/library";
import { linkRoutes } from "./routes/links";
import { listenRoutes } from "./routes/listen";
import { lyricsRoutes } from "./routes/lyrics";
import { storageRoutes } from "./routes/storage";
import { tileCoverRoutes } from "./routes/tile-covers";
import { ensureBucket } from "./storage";
import { dropInterruptedUploads } from "./tracks";

/**
 * A body read whole into memory, before anyone is identified, is a few lines of JSON: it must
 * state its size, and a small one. Only a file being sent may be large: an import, a picture
 * (".../file") or a file of a package. Those routes cap it themselves as it arrives. A package's
 * catalogue is JSON too, about 4 kB per track: it gets room for several thousand.
 */
const SMALL_BODY_BYTES = 1024 * 1024;
const CATALOGUE_BYTES = 32 * 1024 * 1024;
const TAKES_A_FILE = /^\/api\/admin\/(imports|packages\/files)$|\/file$/;
const TAKES_A_CATALOGUE = /^\/api\/admin\/packages\/(plan|apply)$/;
function tooBig(request: Request) {
  const path = new URL(request.url).pathname;
  if (TAKES_A_FILE.test(path)) return false;
  const limit = TAKES_A_CATALOGUE.test(path) ? CATALOGUE_BYTES : SMALL_BODY_BYTES;
  return (
    request.headers.has("transfer-encoding") ||
    Number(request.headers.get("content-length") ?? 0) > limit
  );
}

/** Every API route lives under /api: the web app forwards /api/* here. */
export const app = new Elysia({ prefix: "/api" })
  // An unexpected error is logged here; the browser only gets a sentence, never its details.
  .onError(({ code, error, status }) => {
    if (code === "NOT_FOUND" || code === "VALIDATION" || code === "PARSE") return;
    if (error instanceof ImageError) return status(400, { message: error.message });
    console.error(error);
    return status(500, { message: "Une erreur est survenue. Réessaie dans un instant." });
  })
  .onRequest(({ request, status }) => {
    if (tooBig(request)) return status(413, { message: "Cette demande est trop volumineuse." });
  })
  .get("/health", () => ({ ok: true as const }))
  // Better Auth reads the raw request itself: Elysia must not consume the body first.
  .all("/auth/*", ({ request }) => auth.handler(request), { parse: "none" })
  .use(linkRoutes)
  .use(adminRoutes)
  .use(importRoutes)
  .use(packageRoutes)
  .use(libraryRoutes)
  .use(lyricsRoutes)
  .use(artistRoutes)
  .use(imageRoutes)
  .use(showcaseRoutes)
  .use(faceRoutes)
  .use(storageRoutes)
  .use(listenRoutes)
  .use(collectionRoutes)
  .use(genreRoutes)
  .use(tileCoverRoutes("categories"))
  .use(tileCoverRoutes("genres"));

if (import.meta.main) {
  const env = getEnv();
  await ensureBucket();
  await dropInterruptedUploads();
  // Bun refuses bodies over 128 MB by default: imports may be as large as MAX_UPLOAD_BYTES.
  app.listen({ port: env.API_PORT, maxRequestBodySize: MAX_UPLOAD_BYTES + 1024 * 1024 });
  console.info(`API ready on http://localhost:${env.API_PORT}/api/health`);
  await announceOwnerSetup();
}
