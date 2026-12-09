import { expect, test } from "bun:test";
import { newPlaylistSchema } from "./collection";

test("a playlist name is trimmed, and neither blank nor longer than 60", () => {
  expect(newPlaylistSchema.parse({ name: "  Route de nuit " }).name).toBe("Route de nuit");
  expect(newPlaylistSchema.safeParse({ name: "   " }).success).toBe(false);
  expect(newPlaylistSchema.safeParse({ name: "a".repeat(61) }).success).toBe(false);
  expect(newPlaylistSchema.safeParse({ name: "Ok", owner: "x" }).success).toBe(false);
});
