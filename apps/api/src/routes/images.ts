import { Elysia } from "elysia";
import { prisma } from "../db";
import { s3 } from "../storage";
import { memberGuard } from "./guard";

/** Covers and artist photos, read from storage. A new picture always gets a new id, so the
 *  browser may keep each one for good. */
export const imageRoutes = new Elysia({ prefix: "/images" })
  .use(memberGuard)
  .get("/:id", async ({ params, status }) => {
    const image = await prisma.image.findUnique({ where: { id: params.id } });
    if (!image) return status(404, { message: "Cette image n'existe plus." });
    return new Response(s3.file(image.key).stream(), {
      headers: {
        "content-type": image.contentType,
        "cache-control": "private, max-age=31536000, immutable",
      },
    });
  });
