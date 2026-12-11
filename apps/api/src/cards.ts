import type { Prisma } from "@ondify/db";
import { AI_CATEGORY_KEY, isAdmin, type Role, type TrackCard } from "@ondify/shared";
import { imageView } from "./images";

/** What listeners may see: converted, with a saved sheet. */
export const PUBLISHED = {
  status: "READY",
  publishedAt: { not: null },
} satisfies Prisma.TrackWhereInput;

/** Admins also hear a converted track whose sheet is not saved yet, to check it from the sheet. */
export const audibleBy = (role: Role): Prisma.TrackWhereInput =>
  isAdmin(role) ? { status: "READY" } : PUBLISHED;

/** What the listening space lists: listeners the published tracks, the admin team also the ones
 *  kept for it (a saved sheet, so a licence, but no longer published). Combine it with `AND`. */
export const listedFor = (role: Role): Prisma.TrackWhereInput =>
  isAdmin(role)
    ? { status: "READY", OR: [{ publishedAt: { not: null } }, { license: { not: null } }] }
    : PUBLISHED;

export const CARD = {
  artist: { select: { id: true, name: true } },
  cover: true,
  categories: { where: { key: AI_CATEGORY_KEY }, select: { id: true } },
} satisfies Prisma.TrackInclude;

export const toCard = (track: Prisma.TrackGetPayload<{ include: typeof CARD }>): TrackCard => ({
  id: track.id,
  title: track.title,
  artist: track.artist,
  cover: imageView(track.cover),
  durationMs: track.durationMs ?? 0,
  isAi: track.categories.length > 0,
  team: track.publishedAt === null,
});
