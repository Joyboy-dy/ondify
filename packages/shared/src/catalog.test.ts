import { expect, test } from "bun:test";
import {
  bulkTracksSchema,
  clampPage,
  libraryQuerySchema,
  sameRecording,
  searchFold,
} from "./catalog";

test("clampPage keeps the page inside the list", () => {
  expect(clampPage(1, 0)).toBe(1);
  expect(clampPage(3, 120, 50)).toBe(3);
  expect(clampPage(9, 120, 50)).toBe(3);
  expect(clampPage(0, 120, 50)).toBe(1);
});

test("a hand-edited address falls back to the defaults", () => {
  expect(libraryQuerySchema.parse({ page: "abc", etat: "nope", q: "  nuit " })).toEqual({
    page: 1,
    etat: "tous",
    q: "nuit",
  });
  expect(libraryQuerySchema.parse({})).toEqual({});
  expect(libraryQuerySchema.parse({ page: "2" })).toEqual({ page: 2 });
  expect(libraryQuerySchema.parse({ tri: "x", paroles: "avec", genre: "g".repeat(80) })).toEqual({
    tri: "recents",
    paroles: undefined,
    genre: undefined,
  });
});

test("searchFold folds a search as the database folds titles", () => {
  expect(searchFold("  Beyoncé ")).toBe("beyonce");
  expect(searchFold("Cœur ÉLECTRO")).toBe("coeur electro");
  expect(searchFold("Straße")).toBe("strasse");
});

test("knows one recording from another platform, never another cut or a namesake", () => {
  const song = { title: "Mirage", artist: "Creepy Nuts", durationMs: 138_000 };
  expect(
    sameRecording(song, { title: "MIRAGE", artist: "Creepy Nuts, Ayase", durationMs: 139_500 }),
  ).toBe(true);
  expect(sameRecording(song, { ...song, durationMs: 141_000 })).toBe(false);
  expect(sameRecording(song, { ...song, title: "Mirage (Remix)" })).toBe(false);
  expect(sameRecording(song, { ...song, artist: "Creepy" })).toBe(false);
  // Without an artist, two tracks of the same name may well be two songs.
  expect(sameRecording({ ...song, artist: null }, { ...song, artist: null })).toBe(false);
});

test("an action on the whole list says how many tracks the list showed", () => {
  const action = { type: "delete" };
  expect(bulkTracksSchema.safeParse({ ids: ["a"], action }).success).toBe(true);
  expect(bulkTracksSchema.safeParse({ filter: {}, expected: 120, action }).success).toBe(true);
  // Without the count, a list that grew meanwhile would be deleted whole.
  expect(bulkTracksSchema.safeParse({ filter: {}, action }).success).toBe(false);
  expect(bulkTracksSchema.safeParse({ ids: ["a"], expected: 1, action }).success).toBe(false);
});
