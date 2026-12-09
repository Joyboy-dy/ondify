import { Elysia } from "elysia";
import { genreById } from "@ondify/shared";
import { discover } from "../discover";
import { memberGuard } from "./guard";

/** Découvrir: tracks from other platforms, for everyone signed in. */
export const discoverRoutes = new Elysia()
  .use(memberGuard)
  .get("/discover", ({ query }) =>
    discover({ genre: genreById(query.genre), q: (query.q ?? "").trim().slice(0, 100) }),
  );
