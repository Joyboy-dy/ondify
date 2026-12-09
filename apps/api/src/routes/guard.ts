import { Elysia } from "elysia";
import { isAdmin, toRole, type Role } from "@ondify/shared";
import { auth } from "../auth";

/** The signed-in person and their role, or null. */
async function currentActor(headers: Headers): Promise<{ id: string; role: Role } | null> {
  const session = await auth.api.getSession({ headers });
  return session ? { id: session.user.id, role: toRole(session.user.role) } : null;
}

/**
 * Admin space: every route checks the role here, not only the interface. `scoped` hands the
 * `actor` to the routes of the instance that uses this plugin.
 */
export const adminGuard = new Elysia().resolve({ as: "scoped" }, async ({ request, status }) => {
  const actor = await currentActor(request.headers);
  if (!actor) return status(401, { message: "Connecte-toi pour continuer." });
  if (!isAdmin(actor.role)) return status(403, { message: "Cet espace est réservé aux admins." });
  return { actor };
});

/** Any signed-in person, listener or admin: what listening needs (covers, audio). */
export const memberGuard = new Elysia().resolve({ as: "scoped" }, async ({ request, status }) => {
  const actor = await currentActor(request.headers);
  if (!actor) return status(401, { message: "Connecte-toi pour continuer." });
  return { actor };
});
