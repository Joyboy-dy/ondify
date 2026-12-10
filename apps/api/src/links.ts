import type { LinkInfo, LinkKind, Role } from "@ondify/shared";
import { toRole } from "@ondify/shared";
import type { AccessLink, Prisma } from "@ondify/db";
import { prisma } from "./db";
import { getEnv } from "./env";

const KIND_TO_DB = { invitation: "INVITATION", reset: "RESET", setup: "SETUP" } as const;
const DB_TO_KIND = { INVITATION: "invitation", RESET: "reset", SETUP: "setup" } as const;

const HOUR = 60 * 60 * 1000;
/** How long each kind of link stays valid (docs/ROADMAP.md, phase 1). */
export const LINK_TTL: Record<LinkKind, number> = {
  invitation: 7 * 24 * HOUR,
  reset: 24 * HOUR,
  setup: 24 * HOUR,
};

/** Page of the web app that opens each kind of link. */
const LINK_PATH: Record<LinkKind, string> = {
  invitation: "/i/",
  reset: "/reinitialiser/",
  setup: "/premier-compte/",
};

export const hashToken = (token: string) =>
  new Bun.CryptoHasher("sha256").update(token).digest("hex");

/** 128 random bits, URL-safe. */
const newToken = () =>
  Buffer.from(crypto.getRandomValues(new Uint8Array(16))).toString("base64url");

export type LinkStatus = "valid" | "expired" | "used" | "revoked";

/** Pure: the state of a link at `now`. Revoked and used win over expired. */
export function linkStatus(
  link: Pick<AccessLink, "expiresAt" | "usedAt" | "revokedAt">,
  now = new Date(),
): LinkStatus {
  if (link.revokedAt) return "revoked";
  if (link.usedAt) return "used";
  if (link.expiresAt <= now) return "expired";
  return "valid";
}

export const ownerExists = async () =>
  (await prisma.user.count({ where: { role: "superadmin" } })) > 0;

/** Like `linkStatus`, and a first-account link stops working once the owner exists. */
export async function currentStatus(link: AccessLink): Promise<LinkStatus> {
  const status = linkStatus(link);
  if (status === "valid" && link.kind === "SETUP" && (await ownerExists())) return "used";
  return status;
}

export async function createLink(
  kind: LinkKind,
  options: { role?: Role; targetUserId?: string; createdById?: string } = {},
): Promise<{ url: string; expiresAt: Date; id: string }> {
  const token = newToken();
  const expiresAt = new Date(Date.now() + LINK_TTL[kind]);
  const link = await prisma.accessLink.create({
    data: {
      kind: KIND_TO_DB[kind],
      tokenHash: hashToken(token),
      role: options.role ?? null,
      targetUserId: options.targetUserId ?? null,
      createdById: options.createdById ?? null,
      expiresAt,
    },
  });
  return { url: `${getEnv().APP_URL}${LINK_PATH[kind]}${token}`, expiresAt, id: link.id };
}

export const findLink = (token: string) =>
  prisma.accessLink.findUnique({ where: { tokenHash: hashToken(token) } });

export const linkKind = (link: AccessLink): LinkKind => DB_TO_KIND[link.kind];

/** What the link page shows before its form; the e-mail is only given for set accounts. */
export async function describeLink(link: AccessLink | null): Promise<LinkInfo> {
  if (!link) return { status: "unknown" };
  const status = await currentStatus(link);
  if (status !== "valid") return { status };
  const kind = linkKind(link);
  let email: string | null = null;
  if (kind === "setup") email = getEnv().SUPER_ADMIN_EMAIL;
  if (kind === "reset" && link.targetUserId) {
    email = (await prisma.user.findUnique({ where: { id: link.targetUserId } }))?.email ?? null;
  }
  return {
    status,
    kind,
    role: link.role ? toRole(link.role) : null,
    email,
    expiresAt: link.expiresAt.toISOString(),
  };
}

/**
 * Marks a link used, only if it is still valid: one atomic update, so two people opening the
 * same link at once cannot both use it. Returns false when someone else got there first.
 */
export async function claimLink(id: string): Promise<boolean> {
  const { count } = await prisma.accessLink.updateMany({
    where: { id, usedAt: null, revokedAt: null, expiresAt: { gt: new Date() } },
    data: { usedAt: new Date() },
  });
  return count === 1;
}

/** Cancels the unused links matching `where`. Not `async`: it can join a transaction. */
export const revokeLinks = (where: Prisma.AccessLinkWhereInput) =>
  prisma.accessLink.updateMany({
    where: { ...where, usedAt: null, revokedAt: null },
    data: { revokedAt: new Date() },
  });

/** Gives a claimed link back when the account could not be created. */
export const releaseLink = (id: string) =>
  prisma.accessLink.update({ where: { id }, data: { usedAt: null } });
