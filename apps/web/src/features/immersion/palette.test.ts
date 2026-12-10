import { expect, test } from "bun:test";
import { paletteFrom } from "./palette";

const picture = (...runs: [number, [number, number, number]][]) =>
  runs.flatMap(([count, [r, g, b]]) => Array.from({ length: count }, () => [r, g, b, 255]).flat());

test("the most present hue comes first, then the others", () => {
  const [first, second] = paletteFrom(picture([40, [210, 40, 30]], [10, [30, 60, 200]]));
  expect(first[0]).toBeGreaterThan(first[2]);
  expect(second[2]).toBeGreaterThan(second[0]);
});

test("a single hue gets neighbours of itself", () => {
  const palette = paletteFrom(picture([50, [40, 160, 60]]));
  for (const [r, g, b] of palette) expect(g).toBeGreaterThan(Math.max(r, b));
});

test("a grey picture gets the brand's warm sand first", () => {
  const [first] = paletteFrom(picture([50, [120, 120, 120]]));
  expect(first[0]).toBeGreaterThan(first[2]);
});
