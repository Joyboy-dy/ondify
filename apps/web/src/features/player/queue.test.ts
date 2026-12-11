import { describe, expect, test } from "bun:test";
import type { TrackCard } from "@ondify/shared";
import {
  nextIndex,
  nextRepeat,
  previousIndex,
  reorderUpcoming,
  setShuffle,
  startQueue,
  type Queue,
} from "./queue";

const track = (id: string): TrackCard => ({
  id,
  title: id,
  artist: null,
  team: false,
  cover: null,
  durationMs: 1000,
  isAi: false,
});
const tracks = ["a", "b", "c", "d"].map(track);
const source = { label: "Accueil", href: "/" };
const ids = (queue: Queue) => queue.tracks.map((t) => t.id);
// Always picks the first remaining place: a fixed, readable "shuffle".
const first = () => 0;

describe("queue", () => {
  test("next stops at the end, loops with repeat all, stays with repeat one", () => {
    const queue = startQueue(tracks, 3, source, { shuffle: false, repeat: "off" });
    expect(nextIndex(queue, true)).toBeNull();
    expect(nextIndex({ ...queue, repeat: "all" }, true)).toBe(0);
    expect(nextIndex({ ...queue, repeat: "one" }, true)).toBe(3);
    // Pressing Next leaves a repeated track.
    expect(nextIndex({ ...queue, index: 1, repeat: "one" }, false)).toBe(2);
  });

  test("previous stays on the first track unless the list loops", () => {
    const queue = startQueue(tracks, 0, source, { shuffle: false, repeat: "off" });
    expect(previousIndex(queue)).toBe(0);
    expect(previousIndex({ ...queue, repeat: "all" })).toBe(3);
    expect(previousIndex({ ...queue, index: 2 })).toBe(1);
  });

  test("shuffle puts the current track first, then restores the order around it", () => {
    const queue = startQueue(tracks, 2, source, { shuffle: false, repeat: "off" });
    const mixed = setShuffle(queue, true, first);
    expect(mixed.index).toBe(0);
    expect(ids(mixed)[0]).toBe("c");
    expect([...ids(mixed)].sort()).toEqual(["a", "b", "c", "d"]);
    const back = setShuffle({ ...mixed, index: 2 }, false);
    expect(ids(back)).toEqual(["a", "b", "c", "d"]);
    expect(back.index).toBe(ids(back).indexOf(ids(mixed)[2] as string));
  });

  test("a new queue replaces the playing one, keeping only its settings", () => {
    const playing = startQueue(tracks, 0, source, { shuffle: false, repeat: "all" });
    const other = { label: "Rap", href: "/genres/genre-rap" };
    const queue = startQueue(tracks.slice(1), 2, other, playing);
    expect(queue.tracks[queue.index]?.id).toBe("d");
    expect(queue.source).toEqual(other);
    expect(queue.repeat).toBe("all");
  });

  test("a queue started while shuffling is shuffled", () => {
    const queue = startQueue(tracks, 1, source, { shuffle: true, repeat: "all" }, first);
    expect(queue.shuffle).toBe(true);
    expect(ids(queue)[0]).toBe("b");
    expect(queue.unshuffled).toEqual(tracks);
  });

  test("reordering only moves what comes next", () => {
    const queue = startQueue(tracks, 1, source, { shuffle: false, repeat: "off" });
    expect(ids(reorderUpcoming(queue, ["d", "c"]))).toEqual(["a", "b", "d", "c"]);
    // A stale order, missing a track, changes nothing.
    expect(reorderUpcoming(queue, ["d"])).toBe(queue);
  });

  test("repeat cycles off, all, one", () => {
    expect([nextRepeat("off"), nextRepeat("all"), nextRepeat("one")]).toEqual([
      "all",
      "one",
      "off",
    ]);
  });
});
