import type { TrackCard } from "@ondify/shared";

export type Repeat = "off" | "all" | "one";

/** Where the queue came from, shown as "Lecture depuis …" with a link back. */
export type QueueSource = { label: string; href: string };

export type Queue = {
  /** In play order: what "À suivre" shows. */
  tracks: TrackCard[];
  index: number;
  shuffle: boolean;
  repeat: Repeat;
  /** The order before shuffling, to go back to it. */
  unshuffled: TrackCard[] | null;
  source: QueueSource;
};

function shuffled<T>(items: T[], random: () => number): T[] {
  const copy = [...items];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [copy[i], copy[j]] = [copy[j] as T, copy[i] as T];
  }
  return copy;
}

/** Plays a list from one of its tracks, keeping the shuffle and repeat already chosen. */
export function startQueue(
  tracks: TrackCard[],
  index: number,
  source: QueueSource,
  settings: Pick<Queue, "shuffle" | "repeat">,
  random = Math.random,
): Queue {
  // Only the two settings: the player passes its whole previous queue here.
  const queue: Queue = {
    tracks,
    index,
    unshuffled: null,
    source,
    shuffle: false,
    repeat: settings.repeat,
  };
  return settings.shuffle ? setShuffle(queue, true, random) : queue;
}

/** The track after this one, or null when playback stops. `ended`: the track finished alone. */
export function nextIndex(queue: Queue, ended: boolean): number | null {
  if (ended && queue.repeat === "one") return queue.index;
  if (queue.index + 1 < queue.tracks.length) return queue.index + 1;
  return queue.repeat === "off" ? null : 0;
}

export function previousIndex(queue: Queue): number {
  if (queue.index > 0) return queue.index - 1;
  return queue.repeat === "off" ? 0 : queue.tracks.length - 1;
}

/** Shuffling mixes what comes next and puts the current track first; stopping restores the list. */
export function setShuffle(queue: Queue, on: boolean, random = Math.random): Queue {
  const current = queue.tracks[queue.index];
  if (!current || on === queue.shuffle) return queue;
  if (on) {
    const rest = queue.tracks.filter((_, i) => i !== queue.index);
    return {
      ...queue,
      shuffle: true,
      unshuffled: queue.tracks,
      tracks: [current, ...shuffled(rest, random)],
      index: 0,
    };
  }
  const tracks = queue.unshuffled ?? queue.tracks;
  return {
    ...queue,
    shuffle: false,
    unshuffled: null,
    tracks,
    index: Math.max(
      0,
      tracks.findIndex((track) => track.id === current.id),
    ),
  };
}

/** New order for the tracks after the current one, as track ids. Unknown ids are ignored. */
export function reorderUpcoming(queue: Queue, ids: string[]): Queue {
  const upcoming = queue.tracks.slice(queue.index + 1);
  const byId = new Map(upcoming.map((track) => [track.id, track]));
  const moved = ids.flatMap((id) => byId.get(id) ?? []);
  if (moved.length !== upcoming.length) return queue;
  return { ...queue, tracks: [...queue.tracks.slice(0, queue.index + 1), ...moved] };
}

export const nextRepeat = (repeat: Repeat): Repeat =>
  repeat === "off" ? "all" : repeat === "all" ? "one" : "off";
