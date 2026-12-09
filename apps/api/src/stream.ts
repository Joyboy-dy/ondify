import type { TrackCard } from "@ondify/shared";

/*
 * An Audius stream answers with two redirects, its API then the node that holds the file, before
 * the file itself: about two seconds of silence after a click. Where the file lives is found
 * ahead of time (the first tracks of each list) and kept, so the player goes straight to it.
 */

// Audius signs the file's address for two hours: an hour left for the longest track.
const TTL_MS = 60 * 60_000;
const MAX_KEPT = 1_000;
const HOPS = 2;

const streamUrl = (id: string) =>
  `https://api.audius.co/v1/tracks/${encodeURIComponent(id)}/stream`;

// shortcut: kept per API process, fine while a single API runs; share it if that changes.
const located = new Map<string, { at: number; url: Promise<string> }>();

/** Follows the redirects without downloading the file at the end. */
async function locate(id: string): Promise<string> {
  let url = streamUrl(id);
  for (let hop = 0; hop < HOPS; hop++) {
    const response = await fetch(url, { redirect: "manual", signal: AbortSignal.timeout(8_000) });
    await response.body?.cancel();
    const next = response.headers.get("location");
    if (response.status < 300 || response.status > 399 || !next) {
      if (!response.ok) throw new Error(`answered ${response.status}`);
      break;
    }
    url = new URL(next, url).href;
  }
  return url;
}

/** Where to read an Audius track; its plain stream address when Audius does not answer. */
export function audiusAudio(id: string): Promise<string> {
  const kept = located.get(id);
  if (kept && Date.now() - kept.at < TTL_MS) return kept.url;
  const url = locate(id).catch(() => {
    // Not kept: the next play asks again, and the player tries the plain address meanwhile.
    located.delete(id);
    return streamUrl(id);
  });
  located.set(id, { at: Date.now(), url });
  if (located.size > MAX_KEPT) located.delete(located.keys().next().value ?? "");
  return url;
}

/** Finds the files of the first tracks of a list in the background. */
export function warmAudio(tracks: TrackCard[]) {
  for (const track of tracks) {
    if (track.origin?.platform === "audius") void audiusAudio(track.id.slice("audius:".length));
  }
}
