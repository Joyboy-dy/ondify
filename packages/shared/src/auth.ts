import { z } from "zod";
import type { Paged } from "./catalog";

/** Stored roles (Better Auth `user.role`). Never shown as-is: use `roleLabels`. */
export const ROLES = ["superadmin", "admin", "listener"] as const;
export type Role = (typeof ROLES)[number];

export const roleLabels: Record<Role, string> = {
  superadmin: "Propriétaire",
  admin: "Admin",
  listener: "Auditeur",
};

/** Any role other than a known one (null, unknown) is treated as a listener. */
export function toRole(value: string | null | undefined): Role {
  return ROLES.includes(value as Role) ? (value as Role) : "listener";
}

export const isAdmin = (role: Role) => role === "superadmin" || role === "admin";

/** Roles a person may give through an invitation (only the owner adds admins). */
export function invitableRoles(role: Role): Role[] {
  if (role === "superadmin") return ["listener", "admin"];
  if (role === "admin") return ["listener"];
  return [];
}

/** Whether `actor` may remove the access of, or create a reset link for, `target`. */
export function canManageUser(actor: Role, target: Role): boolean {
  if (target === "superadmin") return false;
  if (actor === "superadmin") return true;
  return actor === "admin" && target === "listener";
}

export const PASSWORD_MIN = 8;
export const PASSWORD_MAX = 128;

export const passwordSchema = z
  .string()
  .min(PASSWORD_MIN, `Le mot de passe doit faire au moins ${PASSWORD_MIN} caractères`)
  .max(PASSWORD_MAX, `Le mot de passe doit faire au plus ${PASSWORD_MAX} caractères`);

export const emailSchema = z.email("Cette adresse e-mail n'est pas valide").trim().toLowerCase();

export const signInSchema = z.object({
  email: emailSchema,
  password: z.string().min(1, "Le mot de passe est requis"),
});

/** Form of the Rejoindre and first account pages. */
export const joinSchema = z.object({
  name: z
    .string()
    .trim()
    .min(1, "Ton nom est requis")
    .max(60, "Ton nom doit faire au plus 60 caractères"),
  email: emailSchema,
  password: passwordSchema,
});

export const resetSchema = z.object({ password: passwordSchema });

export const LINK_KINDS = ["invitation", "reset", "setup"] as const;
export type LinkKind = (typeof LINK_KINDS)[number];

/** What a link page needs to know before showing its form. */
export const linkInfoSchema = z.discriminatedUnion("status", [
  z.object({
    status: z.literal("valid"),
    kind: z.enum(LINK_KINDS),
    role: z.enum(ROLES).nullable(),
    email: z.string().nullable(),
    expiresAt: z.string(),
  }),
  z.object({ status: z.enum(["expired", "used", "revoked", "unknown"]) }),
]);
export type LinkInfo = z.infer<typeof linkInfoSchema>;

export const createInvitationSchema = z.object({ role: z.enum(["listener", "admin"]) });

/** Give back (true) or remove (false) someone's access: never guessed from a missing field. */
export const setAccessSchema = z.object({ allowed: z.boolean() });

/** One line of Admin · Invitations. */
export const invitationRowSchema = z.object({
  id: z.string(),
  role: z.enum(ROLES),
  createdAt: z.string(),
  expiresAt: z.string(),
  usedAt: z.string().nullable(),
  usedByName: z.string().nullable(),
  revokedAt: z.string().nullable(),
});
export type InvitationRow = z.infer<typeof invitationRowSchema>;

/** One line of Admin · Équipe. */
export const memberRowSchema = z.object({
  id: z.string(),
  name: z.string(),
  email: z.string(),
  role: z.enum(ROLES),
  banned: z.boolean(),
  createdAt: z.string(),
});
export type MemberRow = z.infer<typeof memberRowSchema>;

/** Admin · Auditeurs: the people who only listen, newest first. */
export type ListenersPage = Paged<MemberRow>;

/** A freshly created link: the only moment its address is known. */
export const createdLinkSchema = z.object({ url: z.string(), expiresAt: z.string() });
export type CreatedLink = z.infer<typeof createdLinkSchema>;
