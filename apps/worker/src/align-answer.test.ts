import { expect, test } from "bun:test";
import { placeLines } from "./align-answer";

const lines = [
  { timeMs: null, text: "La ville dort" },
  { timeMs: 4_000, text: "Je reste là" },
];

test("the times land on the lines, the doubts stay inside them", () => {
  expect(placeLines(lines, { times: [10_000, 14_200], doubts: [1, 1, 7] })).toEqual({
    lines: [
      { timeMs: 10_000, text: "La ville dort" },
      { timeMs: 14_200, text: "Je reste là" },
    ],
    doubts: [1],
  });
});

test("an answer that does not fit the lines is refused", () => {
  expect(placeLines(lines, { times: [10_000], doubts: [] })).toBeNull();
  expect(placeLines(lines, { error: "busy" })).toBeNull();
  expect(placeLines(lines, null)).toBeNull();
});
