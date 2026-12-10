import { Elysia } from "elysia";
import type { InvitationRow, ListenersPage, MemberRow } from "@ondify/shared";
import {
  ADMIN_PAGE_SIZE,
  canManageUser,
  clampPage,
  listQuerySchema,
  createInvitationSchema,
  invitableRoles,
  setAccessSchema,
  toRole,
} from "@ondify/shared";
import type { Prisma, User } from "@ondify/db";
import { prisma } from "../db";
import { createLink, revokeLinks } from "../links";
import { adminGuard } from "./guard";

const TEAM_ROLES = ["superadmin", "admin"];

function memberRow(u: User): MemberRow {
  return {
    id: u.id,
    name: u.name,
    email: u.email,
    role: toRole(u.role),
    banned: u.banned ?? false,
    createdAt: u.createdAt.toISOString(),
  };
}

export const adminRoutes = new Elysia({ prefix: "/admin" })
  .use(adminGuard)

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

  // The team: a handful of people, without pages.
  .get("/members", async (): Promise<MemberRow[]> =>
    (
      await prisma.user.findMany({
        where: { role: { in: TEAM_ROLES } },
        orderBy: { createdAt: "asc" },
      })
    ).map(memberRow),
  )

  .get("/listeners", async ({ query }): Promise<ListenersPage> => {
    const { q = "", page: asked = 1 } = listQuerySchema.parse(query);
    const words = q.trim();
    // A role left empty reads as a listener, like everywhere else.
    const where: Prisma.UserWhereInput = {
      OR: [{ role: null }, { role: { notIn: TEAM_ROLES } }],
      ...(words
        ? {
            AND: [
              {
                OR: [
                  { name: { contains: words, mode: "insensitive" } },
                  { email: { contains: words, mode: "insensitive" } },
                ],
              },
            ],
          }
        : {}),
    };
    const total = await prisma.user.count({ where });
    const page = clampPage(asked, total);
    const users = await prisma.user.findMany({
      where,
      orderBy: [{ createdAt: "desc" }, { id: "asc" }],
      skip: (page - 1) * ADMIN_PAGE_SIZE,
      take: ADMIN_PAGE_SIZE,
    });
    return { rows: users.map(memberRow), total, page, pageSize: ADMIN_PAGE_SIZE };
  })

  .post("/members/:id/reset-link", async ({ actor, params, status }) => {
    const target = await prisma.user.findUnique({ where: { id: params.id } });
    if (!target || !canManageUser(actor.role, toRole(target.role))) {
      return status(403, { message: "Tu ne peux pas créer de lien pour ce compte." });
    }
    // One at a time: a new link cancels the one that went to the wrong person.
    await revokeLinks({ kind: "RESET", targetUserId: target.id });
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
    const access = prisma.user.update({ where: { id: target.id }, data: { banned: !allowed } });
    if (allowed) await access;
    else {
      // Nothing of theirs stays open: not their sessions, not the links they made or that
      // open their account (an invitation kept aside would let them back in).
      await prisma.$transaction([
        access,
        prisma.session.deleteMany({ where: { userId: target.id } }),
        revokeLinks({ OR: [{ createdById: target.id }, { targetUserId: target.id }] }),
      ]);
    }
    return { ok: true as const };
  });
