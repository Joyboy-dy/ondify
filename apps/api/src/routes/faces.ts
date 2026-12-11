// DiceBear's Toon Head style, CC BY 4.0 (ToonHead, figma.com/community/file/1589627891082866389).
// The lite core skips schema checks: the definition and options are ours, never a visitor's.
import { Avatar, Style } from "@dicebear/core/lite";
import toonHead from "@dicebear/styles/toon-head.json";
import { BRAND_TONES } from "@ondify/shared";
import { Elysia } from "elysia";
import { memberGuard } from "./guard";

const style = new Style(toonHead);
const tones = [...BRAND_TONES];

/** A person's face, drawn from their account id: the web and the phone show the same one. */
export const faceSvg = (seed: string) =>
  new Avatar(style, { seed, backgroundColor: tones }).toString();

export const faceRoutes = new Elysia({ prefix: "/faces" }).use(memberGuard).get(
  "/:id",
  ({ params }) =>
    new Response(faceSvg(params.id), {
      headers: {
        "content-type": "image/svg+xml",
        // The same id always draws the same face; a day leaves room to change the style.
        "cache-control": "private, max-age=86400",
      },
    }),
);
