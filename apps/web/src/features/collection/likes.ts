import { useSyncExternalStore } from "react";
import { callApi } from "@/lib/api";

/*
 * The ids of the tracks the signed-in person likes, for the heart beside every track, in the
 * listening pages as in the player over the admin. One copy for the whole app: a change shows
 * everywhere at once.
 */

let liked: ReadonlySet<string> = new Set();
let owner: string | null = null;
const listeners = new Set<() => void>();

function set(next: ReadonlySet<string>) {
  liked = next;
  for (const listener of listeners) listener();
}

const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => listeners.delete(listener);
};

export const useLiked = (trackId: string): boolean =>
  useSyncExternalStore(
    subscribe,
    () => liked.has(trackId),
    () => false,
  );

/** Loads the person's likes; another account starts from nothing. shortcut: offline at load,
 *  the hearts stay empty until the next page load. */
export function initLikes(viewerId: string): void {
  if (owner === viewerId) return;
  owner = viewerId;
  set(new Set());
  void callApi<string[]>("/likes/ids").then((result) => {
    if (result.ok && owner === viewerId) set(new Set(result.data));
  });
}

const toggled = (ids: ReadonlySet<string>, trackId: string, like: boolean) => {
  const next = new Set(ids);
  if (like) next.add(trackId);
  else next.delete(trackId);
  return next;
};

/** Shows the change at once and takes it back if the server refuses: the error, or null. */
export async function setLiked(trackId: string, like: boolean): Promise<string | null> {
  set(toggled(liked, trackId, like));
  const result = await callApi(
    `/likes/${encodeURIComponent(trackId)}`,
    undefined,
    like ? "PUT" : "DELETE",
  );
  if (result.ok) return null;
  set(toggled(liked, trackId, !like));
  return result.message;
}
