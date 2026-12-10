import { z } from "zod";

/** Response of GET /api/health, shared by the API and the web app. */
export const healthSchema = z.object({ ok: z.literal(true) });

export type Health = z.infer<typeof healthSchema>;

export * from "./auth";
export * from "./library";
export * from "./catalog";
export * from "./listen";
export * from "./collection";
export * from "./lyrics";
export * from "./reclip";
export * from "./deezer";
export * from "./lrclib";
export * from "./package";
