import { expect, test } from "bun:test";
import {
  BRAND_TONES,
  MAX_PLAYLIST_TRACKS,
  newPlaylistSchema,
  playlistToneSchema,
  playlistTracksSchema,
} from "./collection";

test("a playlist name is trimmed, and neither blank nor longer than 60", () => {
  expect(newPlaylistSchema.parse({ name: "  Route de nuit " }).name).toBe("Route de nuit");
  expect(newPlaylistSchema.safeParse({ name: "   " }).success).toBe(false);
  expect(newPlaylistSchema.safeParse({ name: "a".repeat(61) }).success).toBe(false);
  expect(newPlaylistSchema.safeParse({ name: "Ok", owner: "x" }).success).toBe(false);
});

test("a playlist cover takes a brand tone or none, nothing else", () => {
  expect(playlistToneSchema.safeParse({ tone: BRAND_TONES[0] }).success).toBe(true);
  expect(playlistToneSchema.safeParse({ tone: null }).success).toBe(true);
  expect(playlistToneSchema.safeParse({ tone: "#ffffff" }).success).toBe(false);
  expect(playlistToneSchema.safeParse({ tone: "url(x)" }).success).toBe(false);
  expect(playlistToneSchema.safeParse({}).success).toBe(false);
});

test("tracks go in or out of a playlist by batches of one to a full playlist", () => {
  expect(playlistTracksSchema.safeParse({ trackIds: ["a", "b"] }).success).toBe(true);
  expect(playlistTracksSchema.safeParse({ trackIds: [] }).success).toBe(false);
  const tooMany = Array.from({ length: MAX_PLAYLIST_TRACKS + 1 }, (_, i) => `t${i}`);
  expect(playlistTracksSchema.safeParse({ trackIds: tooMany }).success).toBe(false);
  expect(newPlaylistSchema.parse({ name: "Ok" }).trackIds).toBeUndefined();
});
