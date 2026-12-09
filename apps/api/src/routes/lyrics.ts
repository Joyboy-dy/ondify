import { Elysia } from "elysia";
import type { LyricsAlign } from "@ondify/db";
import {
  lyricsSaveSchema,
  parseLyrics,
  writeLyrics,
  type LyricsView,
  type TrackLyricsPage,
} from "@ondify/shared";
import { prisma } from "../db";
import { adminGuard } from "./guard";
import { CARD, toCard } from "../cards";

const LYRICS = { lyrics: true, lyricsDoubts: true, lyricsAlign: true } as const;

const view = (track: {
  lyrics: string | null;
  lyricsDoubts: number[];
  lyricsAlign: LyricsAlign | null;
}): LyricsView => ({
  lines: parseLyrics(track.lyrics ?? ""),
  doubts: track.lyricsDoubts,
  align: track.lyricsAlign,
});

const GONE = { message: "Ce morceau n'existe plus." };
const NOT_READY = { message: "Attends la fin de la conversion pour ajouter les paroles." };

export const lyricsRoutes = new Elysia({ prefix: "/admin" })
  .use(adminGuard)

  .get("/tracks/:id/lyrics", async ({ params, status }) => {
    const track = await prisma.track.findUnique({ where: { id: params.id }, include: CARD });
    if (!track) return status(404, GONE);
    if (track.status !== "READY") return status(409, NOT_READY);
    return { track: toCard(track), lyrics: view(track) } satisfies TrackLyricsPage;
  })

  // The lyrics are stored as the page shows them: section marks and empty lines dropped. Saving
  // during an automatic placing wins: the worker keeps its result only for unchanged lyrics.
  .put("/tracks/:id/lyrics", async ({ params, body, status }) => {
    const parsed = lyricsSaveSchema.safeParse(body);
    if (!parsed.success) return status(400, { message: "Les paroles sont trop longues." });
    const track = await prisma.track.findUnique({
      where: { id: params.id },
      select: { status: true },
    });
    if (!track) return status(404, GONE);
    if (track.status !== "READY") return status(409, NOT_READY);
    const lines = parseLyrics(parsed.data.text);
    const saved = await prisma.track.update({
      where: { id: params.id },
      data: {
        lyrics: lines.length > 0 ? writeLyrics(lines) : null,
        lyricsDoubts: parsed.data.doubts.filter((index) => index < lines.length),
        lyricsAlign: null,
      },
      select: LYRICS,
    });
    return view(saved);
  })

  // The worker hands the lyrics and the audio to the align service; the page asks again later.
  .post("/tracks/:id/lyrics/align", async ({ params, status }) => {
    const track = await prisma.track.findUnique({
      where: { id: params.id },
      select: { status: true, ...LYRICS },
    });
    if (!track) return status(404, GONE);
    if (track.status !== "READY") return status(409, NOT_READY);
    if (!track.lyrics) return status(409, { message: "Ajoute d'abord les paroles." });
    if (track.lyricsAlign === "PENDING") return view(track);
    const [saved] = await prisma.$transaction([
      prisma.track.update({
        where: { id: params.id },
        data: { lyricsAlign: "PENDING" },
        select: LYRICS,
      }),
      prisma.job.create({ data: { kind: "align-lyrics", payload: { trackId: params.id } } }),
    ]);
    return view(saved);
  });
