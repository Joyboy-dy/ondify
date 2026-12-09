import { expect, test } from "bun:test";
import { pickLyrics, type LrclibRecord } from "./lrclib";

const record = (fields: Partial<LrclibRecord>): LrclibRecord => ({
  artistName: "Mina Okabe",
  duration: 170,
  plainLyrics: null,
  syncedLyrics: null,
  ...fields,
});

test("takes the timed lyrics of the same artist at the same length", () => {
  const records = [
    record({ artistName: "Someone Else", syncedLyrics: "[00:01.00]stranger" }),
    record({ duration: 175, syncedLyrics: "[00:01.00]another cut" }),
    record({ plainLyrics: "plain" }),
    record({ duration: 169.4, syncedLyrics: "[00:01.00]right" }),
  ];
  expect(pickLyrics("Mina Okabe", 170_000, records)).toBe("[00:01.00]right");
});

test("knows an artist among several credited, never inside another name", () => {
  const timed = (artistName: string) =>
    record({ artistName, syncedLyrics: `[00:01.00]${artistName}` });
  expect(pickLyrics("Creepy Nuts", 170_000, [timed("Creepy Nuts, Ayase")])).toBe(
    "[00:01.00]Creepy Nuts, Ayase",
  );
  expect(pickLyrics("LiSA", 170_000, [timed("LiSA feat. Felix")])).toBe(
    "[00:01.00]LiSA feat. Felix",
  );
  expect(pickLyrics("Ondify M", 170_000, [timed("M")])).toBeNull();
  expect(pickLyrics("Mina Okabe", 170_000, [timed("Mina")])).toBeNull();
});

test("falls back on plain lyrics, and leaves an instrumental or a far length empty", () => {
  expect(pickLyrics("mina okabe", 170_500, [record({ plainLyrics: "plain" })])).toBe("plain");
  expect(pickLyrics("Mina Okabe", 170_000, [record({})])).toBeNull();
  expect(pickLyrics("Mina Okabe", 200_000, [record({ syncedLyrics: "[00:01.00]x" })])).toBeNull();
});
