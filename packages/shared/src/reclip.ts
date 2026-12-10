import { z } from "zod";

// Reclip, the owner's downloader (MIT): version 1 of its API, as its crates/shared/src/api.rs
// describes it. Music platforms (Spotify, Deezer, Apple Music) come back as an M4A carrying
// the platform's title, artists and cover.

export const reclipProbeSchema = z.discriminatedUnion("kind", [
  z.object({ kind: z.literal("video"), title: z.string() }),
  z.object({
    kind: z.literal("playlist"),
    title: z.string(),
    entries: z.array(
      z.object({
        url: z.string(),
        title: z.string().nullish(),
        playlist_item: z.number().int().nullish(),
      }),
    ),
  }),
]);

export type ReclipProbe = z.infer<typeof reclipProbeSchema>;

export const reclipJobSchema = z.object({
  id: z.string(),
  state: z.enum(["queued", "downloading", "processing", "done", "cancelled", "failed", "expired"]),
  filename: z.string().nullish(),
  size: z.number().nullish(),
  progress: z.number().nullish(),
  error: z.object({ code: z.string() }).nullish(),
});
export type ReclipJob = z.infer<typeof reclipJobSchema>;

const MESSAGES: Record<string, string> = {
  unsupported_url:
    "Ce lien n'est pas pris en charge. Colle le lien d'un morceau, d'un album, d'une playlist ou d'un artiste.",
  invalid_request: "Ce lien n'est pas valide.",
  unavailable: "Ce morceau n'est pas disponible depuis ce lien.",
  private: "Ce contenu est privé : il ne peut pas être importé.",
  geo_blocked: "Ce morceau n'est pas disponible depuis le pays du serveur.",
  too_large: "Ce fichier est trop lourd pour être importé.",
  too_long: "Ce morceau est trop long pour être importé.",
  bot_check: "La plateforme demande une vérification. Réessaie plus tard.",
  rate_limited: "Trop de demandes d'un coup. Réessaie dans quelques minutes.",
  unauthorized: "Le service de téléchargement refuse la clé d'accès d'Ondify.",
  forbidden: "Le service de téléchargement refuse la clé d'accès d'Ondify.",
  forbidden_target: "Ce lien est refusé par le service de téléchargement.",
  blocked: "Ce lien est refusé par le service de téléchargement.",
  cancelled: "Le téléchargement a été annulé.",
  timeout: "Le téléchargement a pris trop de temps.",
};

/** Reclip's errors that a later try may get past. */
const PASSING = new Set(["timeout", "interrupted", "internal", "rate_limited", "bot_check"]);

/** A Reclip error, its message said for the admin. */
export class ReclipError extends Error {
  readonly passing: boolean;
  constructor(readonly code: string) {
    super(
      MESSAGES[code] ?? "Le service de téléchargement ne répond pas. Réessaie dans un instant.",
    );
    this.passing = PASSING.has(code) || !(code in MESSAGES);
  }
}

/** Calls Reclip's API at `base`, its address without /api/v1. */
export function callReclip(
  base: string,
  key: string,
  path: string,
  {
    body,
    method,
    timeoutMs = 60_000,
  }: { body?: unknown; method?: string; timeoutMs?: number } = {},
): Promise<Response> {
  return fetch(`${base.replace(/\/+$/, "")}/api/v1${path}`, {
    method: method ?? (body === undefined ? "GET" : "POST"),
    headers: {
      authorization: `Bearer ${key}`,
      accept: "application/json",
      ...(body === undefined ? {} : { "content-type": "application/json" }),
    },
    body: body === undefined ? undefined : JSON.stringify(body),
    signal: AbortSignal.timeout(timeoutMs),
  });
}

/** Reads a Reclip answer with `schema`, or throws its error. */
export async function readReclip<T>(response: Response, schema: z.ZodType<T>): Promise<T> {
  const body: unknown = await response.json().catch(() => null);
  if (!response.ok) {
    const error = z.object({ code: z.string() }).safeParse(body);
    throw new ReclipError(error.success ? error.data.code : "internal");
  }
  const parsed = schema.safeParse(body);
  if (!parsed.success) throw new ReclipError("internal");
  return parsed.data;
}
