import { Elysia } from "elysia";
import { getEnv } from "./env";

/** Every API route lives under /api: the web app forwards /api/* here. */
export const app = new Elysia({ prefix: "/api" }).get("/health", () => ({ ok: true as const }));

if (import.meta.main) {
  const env = getEnv();
  app.listen(env.API_PORT);
  console.info(`API ready on http://localhost:${env.API_PORT}/api/health`);
}
