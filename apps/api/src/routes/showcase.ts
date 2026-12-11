import { Elysia } from "elysia";
import { PUBLISHED } from "../cards";
import { prisma } from "../db";
import { s3 } from "../storage";

/** How many covers the sign-in screens show. */
export const SHOWCASE_SIZE = 3;
const SLOTS = Array.from({ length: SHOWCASE_SIZE }, (_, i) => String(i));

/** The covers of the latest published tracks, shown before signing in: only these few images
 *  are open to anyone, never a title, an artist or a listener's playlist. */
export const showcaseRoutes = new Elysia({ prefix: "/showcase" }).get(
  "/:slot",
  async ({ params, status }) => {
    const slot = SLOTS.indexOf(params.slot);
    if (slot < 0) return status(404, { message: "Aucune pochette ici." });
    const [track] = await prisma.track.findMany({
      where: { ...PUBLISHED, coverId: { not: null } },
      orderBy: { publishedAt: "desc" },
      skip: slot,
      take: 1,
      select: { cover: { select: { key: true, contentType: true } } },
    });
    if (!track?.cover) return status(404, { message: "Aucune pochette ici." });
    return new Response(s3.file(track.cover.key).stream(), {
      headers: {
        "content-type": track.cover.contentType,
        // The latest tracks change: an hour keeps the screen fresh without asking at every visit.
        "cache-control": "public, max-age=3600",
      },
    });
  },
);
