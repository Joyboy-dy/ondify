import { Elysia } from "elysia";
import { isAdmin, toRole, type Role } from "@ondify/shared";
import { auth } from "../auth";
import { prisma } from "../db";
import { getEnv } from "../env";
import { MEDIA_PATH, readMediaTicket } from "../media-ticket";

/** The signed-in person and their role, or null. A session comes as the web's cookie or, from
 *  the phone app, as a bearer token; the phone's player and images send a media ticket instead. */
async function currentActor(request: Request): Promise<{ id: string; role: Role } | null> {
  const session = await auth.api.getSession({ headers: request.headers });
  if (session) return { id: session.user.id, role: toRole(session.user.role) };
  const url = new URL(request.url);
  const ticket = url.searchParams.get("ticket");
  if (!ticket || request.method !== "GET" || !MEDIA_PATH.test(url.pathname)) return null;
  const userId = readMediaTicket(ticket, getEnv().BETTER_AUTH_SECRET);
  if (!userId) return null;
  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: { role: true, banned: true },
  });
  return user && !user.banned ? { id: userId, role: toRole(user.role) } : null;
}

/**
 * Admin space: every route checks the role here, not only the interface. `scoped` hands the
 * `actor` to the routes of the instance that uses this plugin.
 */
export const adminGuard = new Elysia().resolve({ as: "scoped" }, async ({ request, status }) => {
  const actor = await currentActor(request);
  if (!actor) return status(401, { message: "Connecte-toi pour continuer." });
  if (!isAdmin(actor.role)) return status(403, { message: "Cet espace est réservé aux admins." });
  return { actor };
});

/** Any signed-in person, listener or admin: what listening needs (covers, audio). */
export const memberGuard = new Elysia().resolve({ as: "scoped" }, async ({ request, status }) => {
  const actor = await currentActor(request);
  if (!actor) return status(401, { message: "Connecte-toi pour continuer." });
  return { actor };
});
