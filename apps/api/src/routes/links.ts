import { Elysia } from "elysia";
import { joinSchema, resetSchema, toRole } from "@ondify/shared";
import { auth } from "../auth";
import { prisma } from "../db";
import { getEnv } from "../env";
import { claimLink, currentStatus, describeLink, findLink, linkKind, releaseLink } from "../links";

/** Message of a link that can no longer be used. */
const UNUSABLE = {
  expired: "Ce lien a expiré. Demande-en un nouveau à la personne qui te l'a envoyé.",
  used: "Ce lien a déjà servi. Demande-en un nouveau à la personne qui te l'a envoyé.",
  revoked: "Ce lien a été annulé. Demande-en un nouveau à la personne qui te l'a envoyé.",
  unknown: "Ce lien n'existe pas. Vérifie qu'il a été copié en entier.",
} as const;

const firstIssue = (error: { issues: { message: string }[] }) =>
  error.issues[0]?.message ?? "Vérifie les champs du formulaire.";

/** Public pages opened by a single-use link: invitation, first account, password reset. */
export const linkRoutes = new Elysia({ prefix: "/links" })
  .get("/:token", async ({ params }) => describeLink(await findLink(params.token)))
  .post("/:token", async ({ params, body, status }) => {
    const link = await findLink(params.token);
    if (!link) return status(410, { message: UNUSABLE.unknown });
    const state = await currentStatus(link);
    if (state !== "valid") return status(410, { message: UNUSABLE[state] });
    const kind = linkKind(link);

    if (kind === "reset") {
      const parsed = resetSchema.safeParse(body);
      if (!parsed.success) return status(400, { message: firstIssue(parsed.error) });
      if (!link.targetUserId || !(await claimLink(link.id)))
        return status(410, { message: UNUSABLE.used });
      const ctx = await auth.$context;
      await ctx.internalAdapter.updatePassword(
        link.targetUserId,
        await ctx.password.hash(parsed.data.password),
      );
      // A new password closes every open session of the account.
      await ctx.internalAdapter.deleteUserSessions(link.targetUserId);
      await prisma.accessLink.update({
        where: { id: link.id },
        data: { usedById: link.targetUserId },
      });
      return { ok: true as const };
    }

    const parsed = joinSchema.safeParse(body);
    if (!parsed.success) return status(400, { message: firstIssue(parsed.error) });
    const { name, email, password } = parsed.data;
    if (kind === "setup" && email !== getEnv().SUPER_ADMIN_EMAIL) {
      return status(400, { message: "Utilise l'adresse prévue pour le compte du propriétaire." });
    }
    if (await prisma.user.findUnique({ where: { email } })) {
      return status(409, { message: "Un compte existe déjà avec cette adresse. Connecte-toi." });
    }
    if (!(await claimLink(link.id))) return status(410, { message: UNUSABLE.used });

    const role = kind === "setup" ? "superadmin" : toRole(link.role);
    let userId: string;
    try {
      userId = (await auth.api.createUser({ body: { name, email, password, role } })).user.id;
    } catch (error) {
      await releaseLink(link.id);
      throw error;
    }
    await prisma.accessLink.update({ where: { id: link.id }, data: { usedById: userId } });

    // Signed in straight away: the response carries Better Auth's session cookie.
    const signIn = await auth.api.signInEmail({ body: { email, password }, asResponse: true });
    return new Response(JSON.stringify({ ok: true }), {
      headers: {
        "content-type": "application/json",
        "set-cookie": signIn.headers.get("set-cookie") ?? "",
      },
    });
  });
