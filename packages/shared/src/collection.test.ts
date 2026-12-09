import { expect, test } from "bun:test";
import { BRAND_TONES, newPlaylistSchema, playlistToneSchema } from "./collection";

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
