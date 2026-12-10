/** Calls the API from the browser (same origin, through /api). Errors come back in French. */
export type ApiResult<T> = { ok: true; data: T } | { ok: false; status: number; message: string };

const FALLBACK = "Une erreur est survenue. Réessaie dans un instant.";

const OFFLINE = "Le serveur ne répond pas. Vérifie ta connexion puis réessaie.";

async function answerOf<T>(response: Response | null): Promise<ApiResult<T>> {
  if (!response) return { ok: false, status: 0, message: OFFLINE };
  const data: unknown = await response.json().catch(() => null);
  if (response.ok) return { ok: true, data: data as T };
  const message =
    data && typeof data === "object" && "message" in data && typeof data.message === "string"
      ? data.message
      : FALLBACK;
  return { ok: false, status: response.status, message };
}

/** `?q=nuit&page=2` from the values that are set. */
export function queryString(values: Record<string, string | number | undefined>): string {
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(values)) {
    if (value !== undefined && value !== "") params.set(key, String(value));
  }
  const text = params.toString();
  return text ? `?${text}` : "";
}

export async function callApi<T>(
  path: string,
  body?: unknown,
  method: "GET" | "POST" | "PUT" | "PATCH" | "DELETE" = body === undefined ? "GET" : "POST",
): Promise<ApiResult<T>> {
  const response = await fetch(`/api${path}`, {
    method,
    headers: body === undefined ? undefined : { "content-type": "application/json" },
    body: body === undefined ? undefined : JSON.stringify(body),
  }).catch(() => null);
  return answerOf<T>(response);
}

/** Sends a file as the raw request body, as the API's file routes expect. */
export async function sendFile<T>(path: string, file: File): Promise<ApiResult<T>> {
  const response = await fetch(`/api${path}`, {
    method: "POST",
    headers: { "content-type": file.type || "application/octet-stream" },
    body: file,
  }).catch(() => null);
  return answerOf<T>(response);
}

const SIGN_IN_ERRORS: Record<string, string> = {
  INVALID_EMAIL_OR_PASSWORD: "L'e-mail ou le mot de passe ne correspond pas.",
  BANNED_USER: "Ton accès a été retiré. Demande à la personne qui gère l'appli.",
};

/** Better Auth answers in English with a code: show our own sentence instead. */
export async function signIn(email: string, password: string): Promise<string | null> {
  const response = await fetch("/api/auth/sign-in/email", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ email, password }),
  }).catch(() => null);
  if (!response) return OFFLINE;
  if (response.ok) return null;
  if (response.status === 429) return "Trop d'essais. Attends une minute avant de réessayer.";
  const data = (await response.json().catch(() => null)) as { code?: string } | null;
  return SIGN_IN_ERRORS[data?.code ?? ""] ?? FALLBACK;
}

/** False when the server did not get it (no network, server down): the session is still open. */
export async function signOut(): Promise<boolean> {
  const response = await fetch("/api/auth/sign-out", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: "{}",
  }).catch(() => null);
  // A refusal still means the server holds no session for this browser.
  return response !== null && response.status < 500;
}

/**
 * Only a path inside the app, never another site, may follow a sign-in. Browsers read
 * "/\site" like "//site", so a backslash after the first slash is refused too.
 */
export function safeRedirect(value: unknown): string {
  return typeof value === "string" && /^\/(?![/\\])/.test(value) ? value : "/";
}

export const formatDay = (iso: string) =>
  new Intl.DateTimeFormat("fr-FR", { day: "numeric", month: "long" }).format(new Date(iso));
