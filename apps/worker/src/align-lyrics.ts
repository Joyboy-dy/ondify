import { parseLyrics, writeLyrics } from "@ondify/shared";
import { placeLines } from "./align-answer";
import { env } from "./env";
import { MediaError } from "./media";
import { prisma, s3 } from "./services";

/** A song takes a minute or two on the server's processor; the very first also fetches the model. */
const TIMEOUT_MS = 20 * 60 * 1000;

/**
 * Places a track's known lyrics with the align service. The result is kept only if the lyrics
 * are still those sent: an admin may have saved others in the meantime.
 */
export async function alignLyrics(trackId: string): Promise<void> {
  const track = await prisma.track.findUnique({
    where: { id: trackId },
    select: { lyrics: true, audioKey: true },
  });
  if (!track?.lyrics || !track.audioKey) {
    await alignFailed(trackId);
    return;
  }
  if (!env.ALIGN_URL) throw new MediaError("ALIGN_URL is not set: no align service to call.");

  const lines = parseLyrics(track.lyrics);
  const form = new FormData();
  form.append("audio", new Blob([await s3.file(track.audioKey).arrayBuffer()]), "audio");
  form.append("lines", JSON.stringify(lines.map((line) => line.text)));
  const response = await fetch(new URL("/align", env.ALIGN_URL), {
    method: "POST",
    body: form,
    signal: AbortSignal.timeout(TIMEOUT_MS),
  });
  // Lyrics in a script the service cannot match (Japanese, Arabic…): no try will change that.
  if (response.status === 422) throw new MediaError("The align service cannot read these lyrics.");
  if (!response.ok) throw new Error(`The align service answered ${response.status}.`);
  const placed = placeLines(lines, await response.json().catch(() => null));
  if (!placed) throw new MediaError("The align service's answer does not fit the lyrics.");

  await prisma.track.updateMany({
    where: { id: trackId, lyrics: track.lyrics },
    data: { lyrics: writeLyrics(placed.lines), lyricsDoubts: placed.doubts, lyricsAlign: "DONE" },
  });
}

/** The page then offers to place the lines by ear. Lyrics saved meanwhile are left alone. */
export async function alignFailed(trackId: string): Promise<void> {
  await prisma.track.updateMany({
    where: { id: trackId, lyricsAlign: "PENDING" },
    data: { lyricsAlign: "FAILED" },
  });
}
