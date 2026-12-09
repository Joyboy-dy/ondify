import { expect, test } from "bun:test";
import { coverArt, toneFor } from "./generated-art";

test("a seed always gets the same tone and the same cover", () => {
  expect(toneFor("calme")).toBe(toneFor("calme"));
  expect(toneFor("")).toMatch(/^#[0-9a-f]{6}$/);
  expect(coverArt("track-1")).toBe(coverArt("track-1"));
  expect(coverArt("track-1")).not.toBe(coverArt("track-2"));
});
