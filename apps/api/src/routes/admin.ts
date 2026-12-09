import { Elysia } from "elysia";
import type { InvitationRow, MemberRow, Role } from "@ondify/shared";
import {
  canManageUser,
  createInvitationSchema,
  invitableRoles,
  isAdmin,
  setAccessSchema,
  toRole,
} from "@ondify/shared";
import { auth } from "../auth";
import { prisma } from "../db";
import { createLink } from "../links";

/** The signed-in person and their role, or null. */
async function currentActor(headers: Headers): Promise<{ id: string; role: Role } | null> {
  const session = await auth.api.getSession({ headers });
  return session ? { id: session.user.id, role: toRole(session.user.role) } : null;
}

/** Admin space: every route checks the role here, not only the interface. */
export const adminRoutes = new Elysia({ prefix: "/admin" })
  .resolve(async ({ request, status }) => {
    const actor = await currentActor(request.headers);
    if (!actor) return status(401, { message: "Connecte-toi pour continuer." });
    if (!isAdmin(actor.role)) return status(403, { message: "Cet espace est réservé aux admins." });
    return { actor };
  })

  .get("/invitations", async (): Promise<InvitationRow[]> => {
    const links = await prisma.accessLink.findMany({
      where: { kind: "INVITATION" },
      orderBy: { createdAt: "desc" },
      take: 50,
    });
    const users = await prisma.user.findMany({
      where: { id: { in: links.flatMap((l) => (l.usedById ? [l.usedById] : [])) } },
      select: { id: true, name: true },
    });
    const names = new Map(users.map((u) => [u.id, u.name]));
    return links.map((l) => ({
      id: l.id,
      role: toRole(l.role),
      createdAt: l.createdAt.toISOString(),
      expiresAt: l.expiresAt.toISOString(),
      usedAt: l.usedAt?.toISOString() ?? null,
      usedByName: l.usedById ? (names.get(l.usedById) ?? null) : null,
      revokedAt: l.revokedAt?.toISOString() ?? null,
    }));
  })

  .post("/invitations", async ({ actor, body, status }) => {
    const parsed = createInvitationSchema.safeParse(body);
    if (!parsed.success || !invitableRoles(actor.role).includes(parsed.data.role)) {
      return status(403, { message: "Seul le propriétaire peut inviter un admin." });
    }
    const link = await createLink("invitation", { role: parsed.data.role, createdById: actor.id });
    return { url: link.url, expiresAt: link.expiresAt.toISOString() };
  })

  // Revoking follows the same rule as inviting: an admin cannot cancel the owner's admin links.
  .post("/invitations/:id/revoke", async ({ actor, params, status }) => {
    const { count } = await prisma.accessLink.updateMany({
      where: {
        id: params.id,
        kind: "INVITATION",
        role: { in: invitableRoles(actor.role) },
        usedAt: null,
        revokedAt: null,
      },
      data: { revokedAt: new Date() },
    });
    if (count === 0) {
      return status(404, {
        message: "Ce lien a déjà servi, a été annulé, ou tu ne peux pas l'annuler.",
      });
    }
    return { ok: true as const };
  })

  .get("/members", async (): Promise<MemberRow[]> => {
    const users = await prisma.user.findMany({ orderBy: { createdAt: "asc" } });
    return users.map((u) => ({
      id: u.id,
      name: u.name,
      email: u.email,
      role: toRole(u.role),
      banned: u.banned ?? false,
      createdAt: u.createdAt.toISOString(),
    }));
  })

  .post("/members/:id/reset-link", async ({ actor, params, status }) => {
    const target = await prisma.user.findUnique({ where: { id: params.id } });
    if (!target || !canManageUser(actor.role, toRole(target.role))) {
      return status(403, { message: "Tu ne peux pas créer de lien pour ce compte." });
    }
    const link = await createLink("reset", { targetUserId: target.id, createdById: actor.id });
    return { url: link.url, expiresAt: link.expiresAt.toISOString() };
  })

  .post("/members/:id/access", async ({ actor, params, body, status }) => {
    const parsed = setAccessSchema.safeParse(body);
    if (!parsed.success)
      return status(400, { message: "Précise s'il faut donner ou retirer l'accès." });
    const target = await prisma.user.findUnique({ where: { id: params.id } });
    if (!target || !canManageUser(actor.role, toRole(target.role))) {
      return status(403, { message: "Tu ne peux pas changer l'accès de ce compte." });
    }
    const { allowed } = parsed.data;
    await prisma.user.update({ where: { id: target.id }, data: { banned: !allowed } });
    if (!allowed) await prisma.session.deleteMany({ where: { userId: target.id } });
    return { ok: true as const };
  });
