import { useSyncExternalStore } from "react";
import type { TrackCard } from "@ondify/shared";

/*
 * Tracks kept on this device. Files go to Cache Storage, where public/sw.js serves them; the
 * list stays in localStorage, like the player's resume, so it reads without network.
 * One account at a time: another account signing in on the device empties everything.
 */

// Shared with public/sw.js.
const SHELL = "ondify-shell";
const FILES = "ondify-downloads";
export const OFFLINE_PAGE = "/hors-ligne";
const KEY = "ondify:downloads";

/** "waiting": not on the device yet, being fetched or held until the network comes back. */
export type Download = { track: TrackCard; bytes: number; state: "done" | "waiting" };
type Saved = { userId: string; items: Download[] };

let saved: Saved | null = null;
const NONE: Download[] = [];
const listeners = new Set<() => void>();

const notify = () => {
  for (const listener of listeners) listener();
};

function set(items: Download[]) {
  if (!saved) return;
  saved = { ...saved, items };
  localStorage.setItem(KEY, JSON.stringify(saved));
  notify();
}

const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => listeners.delete(listener);
};

export const useDownloads = () =>
  useSyncExternalStore(
    subscribe,
    () => saved?.items ?? NONE,
    () => NONE,
  );

const audioUrl = (id: string) => `/api/tracks/${id}/audio`;
const lyricsUrl = (id: string) => `/api/tracks/${id}/lyrics`;
const coverUrl = (track: TrackCard) =>
  track.cover?.url.startsWith("/api/images/") ? track.cover.url : null;

/** Page and file addresses a page needs: what the Hors ligne page must keep to open offline. */
export const assetsOf = (text: string): string[] => [
  ...new Set(text.match(/\/(?:assets|fonts)\/[^"'()\s<>]+/g) ?? []),
];

/** Keeps the Hors ligne page and its files, so the app opens without network. */
export async function refreshShell() {
  const response = await fetch(OFFLINE_PAGE).catch(() => null);
  if (!response?.ok) return;
  const html = await response.text();
  const wanted = assetsOf(html);
  // Styles name the font files: those come along too.
  for (const style of wanted.filter((url) => url.endsWith(".css"))) {
    const css = await fetch(style)
      .then((answer) => answer.text())
      .catch(() => "");
    wanted.push(...assetsOf(css).filter((url) => !wanted.includes(url)));
  }
  const cache = await caches.open(SHELL);
  const kept = new Set((await cache.keys()).map((request) => new URL(request.url).pathname));
  await cache.addAll(wanted.filter((url) => !kept.has(url)));
  for (const url of kept) {
    if (url !== OFFLINE_PAGE && !wanted.includes(url)) await cache.delete(url);
  }
  await cache.put(
    OFFLINE_PAGE,
    new Response(html, { headers: { "content-type": "text/html; charset=utf-8" } }),
  );
}

/** Empties the device: on sign-out, or when another account signs in. */
export async function clearDevice() {
  saved = null;
  localStorage.removeItem(KEY);
  notify();
  await Promise.all([caches.delete(SHELL), caches.delete(FILES)]).catch(() => undefined);
}

export class Refused extends Error {
  constructor(readonly status: number) {
    super(`HTTP ${status}`);
  }
}

/** Fetches a file into the cache; its size in bytes. A network failure throws a TypeError. */
async function keep(cache: Cache, url: string): Promise<number> {
  const response = await fetch(url);
  if (!response.ok) throw new Refused(response.status);
  const file = await response.blob();
  const type = response.headers.get("content-type") ?? "application/octet-stream";
  await cache.put(url, new Response(file, { headers: { "content-type": type } }));
  return file.size;
}

async function fetchOne(cache: Cache, track: TrackCard): Promise<number> {
  // A cover since replaced, or lyrics the server refuses: the track plays without them.
  const bonus = (error: unknown) => {
    if (!(error instanceof Refused)) throw error;
    return 0;
  };
  let bytes = await keep(cache, audioUrl(track.id));
  const cover = coverUrl(track);
  if (cover) bytes += await keep(cache, cover).catch(bonus);
  await keep(cache, lyricsUrl(track.id)).catch(bonus);
  return bytes;
}

/**
 * What a download that failed becomes. "wait": no network, it comes when the network is back.
 * "later": the connection was cut, the server is down or the session ended, and the person is
 * told. "gone" and "no-room": it leaves the list.
 */
export function afterFailure(
  error: unknown,
  online: boolean,
): "wait" | "later" | "gone" | "no-room" {
  if (error instanceof TypeError) return online ? "later" : "wait";
  if (error instanceof Refused) return error.status === 404 ? "gone" : "later";
  return "no-room";
}

const NO_ROOM = "Plus de place sur cet appareil : retire des morceaux pour en garder d'autres.";
const GONE = "Certains morceaux ne sont plus disponibles.";
const LATER =
  "Le téléchargement s'est interrompu. Relance-le, ou il reprendra à ta prochaine visite.";

let chain: Promise<unknown> = Promise.resolve();
let runs = 0;

/** Whether files are being fetched now: a waiting track with nothing running was cut short. */
export const useFetching = () =>
  useSyncExternalStore(
    subscribe,
    () => runs > 0,
    () => false,
  );

/** What a track that is not on the device yet says. */
export const waitingLabel = (online: boolean, fetching: boolean) =>
  !online
    ? "Reprendra au retour du réseau"
    : fetching
      ? "Téléchargement en cours"
      : "Téléchargement interrompu";

/** Downloads tracks one after the other; a message for the person if some could not be kept. */
export function downloadTracks(tracks: TrackCard[]): Promise<string | null> {
  if (!saved) return Promise.resolve(null);
  const known = new Set(saved.items.map((item) => item.track.id));
  const added = tracks.filter((track) => !known.has(track.id));
  set([...saved.items, ...added.map((track) => ({ track, bytes: 0, state: "waiting" as const }))]);
  void navigator.storage?.persist?.().catch(() => false);
  runs += 1;
  const run = chain
    .then(() => fetchWaiting(new Set(tracks.map((track) => track.id))))
    .finally(() => {
      runs -= 1;
      notify();
    });
  chain = run.catch(() => undefined);
  return run;
}

async function fetchWaiting(ids: Set<string>): Promise<string | null> {
  const cache = await caches.open(FILES);
  const owner = saved?.userId;
  let message: string | null = null;
  for (const id of ids) {
    // Read the list again each time: the person may have removed a track meanwhile.
    const item = saved?.items.find((each) => each.track.id === id);
    if (!item || item.state === "done") continue;
    try {
      const bytes = await fetchOne(cache, item.track);
      // Removed during the download, or signed out: its files must not stay behind.
      if (saved?.userId !== owner || !saved?.items.some((each) => each.track.id === id)) {
        await dropFiles(cache, [item.track], saved?.items ?? []);
        continue;
      }
      set(
        saved.items.map((each) =>
          each.track.id === id ? { ...each, bytes, state: "done" } : each,
        ),
      );
    } catch (error) {
      const fate = afterFailure(error, navigator.onLine);
      if (fate === "wait") return message;
      if (fate === "later") return LATER;
      message = fate === "gone" ? GONE : NO_ROOM;
      await removeDownloads([id]);
    }
  }
  await refreshShell().catch(() => undefined);
  return message;
}

async function dropFiles(cache: Cache, tracks: TrackCard[], kept: Download[]) {
  for (const track of tracks) {
    const cover = coverUrl(track);
    await Promise.all([
      cache.delete(audioUrl(track.id)),
      cache.delete(lyricsUrl(track.id)),
      // Another kept track may share the cover.
      cover && !kept.some((each) => coverUrl(each.track) === cover) ? cache.delete(cover) : null,
    ]);
  }
}

export async function removeDownloads(ids: string[]) {
  if (!saved) return;
  const removed = saved.items.filter((item) => ids.includes(item.track.id));
  const kept = saved.items.filter((item) => !ids.includes(item.track.id));
  set(kept);
  await dropFiles(
    await caches.open(FILES),
    removed.map((item) => item.track),
    kept,
  );
}

const retry = () => {
  const waiting = saved?.items.filter((item) => item.state === "waiting") ?? [];
  if (waiting.length > 0) void downloadTracks(waiting.map((item) => item.track));
};

/** Loads this person's downloads, resumes the unfinished ones, and keeps the offline page fresh. */
export function initDownloads(userId: string): () => void {
  let stored: Saved | null;
  try {
    stored = JSON.parse(localStorage.getItem(KEY) ?? "null") as Saved | null;
  } catch {
    stored = null;
  }
  // Downloads wait for the previous account's files to be gone.
  if (stored && stored.userId !== userId) chain = clearDevice();
  saved = stored?.userId === userId ? stored : { userId, items: [] };
  notify();
  if (navigator.onLine && saved.items.length > 0) {
    retry();
    void refreshShell().catch(() => undefined);
  }
  addEventListener("online", retry);
  return () => removeEventListener("online", retry);
}
