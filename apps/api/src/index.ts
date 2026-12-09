import { Elysia } from "elysia";
import { auth } from "./auth";
import { getEnv } from "./env";
import { announceOwnerSetup } from "./owner";
import { adminRoutes } from "./routes/admin";
import { linkRoutes } from "./routes/links";

/** Every API route lives under /api: the web app forwards /api/* here. */
export const app = new Elysia({ prefix: "/api" })
  .get("/health", () => ({ ok: true as const }))
  // Better Auth reads the raw request itself: Elysia must not consume the body first.
  .all("/auth/*", ({ request }) => auth.handler(request), { parse: "none" })
  .use(linkRoutes)
  .use(adminRoutes);

if (import.meta.main) {
  const env = getEnv();
  app.listen(env.API_PORT);
  console.info(`API ready on http://localhost:${env.API_PORT}/api/health`);
  await announceOwnerSetup();
}
