import { createHmac, timingSafeEqual } from "node:crypto";

/** How long a ticket opens the audio and the covers: a long listening session, not for good. */
export const MEDIA_TICKET_TTL_MS = 12 * 60 * 60 * 1000;

/** Only these reads accept a ticket: a phone's player and images cannot send a header. */
export const MEDIA_PATH = /^\/api\/(?:images\/[^/]+|faces\/[^/]+|tracks\/[^/]+\/audio)$/;

const sign = (payload: string, secret: string) =>
  createHmac("sha256", `media-ticket:${secret}`).update(payload).digest("base64url");

/** `<user id>.<expiry in ms>.<signature>`, for the `ticket` query of a media address. */
export function issueMediaTicket(userId: string, secret: string, now = Date.now()) {
  const expiresAt = now + MEDIA_TICKET_TTL_MS;
  const payload = `${userId}.${expiresAt}`;
  return { ticket: `${payload}.${sign(payload, secret)}`, expiresAt };
}

/** The user id a ticket was given to, or null when it is forged, damaged or expired. */
export function readMediaTicket(ticket: string, secret: string, now = Date.now()): string | null {
  const [userId, expiry, signature, ...rest] = ticket.split(".");
  if (!userId || !expiry || !signature || rest.length) return null;
  const expected = Buffer.from(sign(`${userId}.${expiry}`, secret));
  const given = Buffer.from(signature);
  if (expected.length !== given.length || !timingSafeEqual(expected, given)) return null;
  return Number(expiry) > now ? userId : null;
}
