import { expect, test } from "bun:test";
import { createDetail } from "./detail";

const frames = (detail: ReturnType<typeof createDetail<string>>, count: number, elapsed: number) =>
  Array.from({ length: count }, () => detail.frame(elapsed)).at(-1);

test("a heavy scene draws fewer pixels, without blurring the next one", () => {
  const detail = createDetail<string>();
  detail.show("fur");
  expect(frames(detail, 40, 0.05)).toBe(0.75);
  const dropped = frames(detail, 60, 0.05) ?? 1;
  expect(dropped).toBeLessThan(0.75);

  detail.show("waves");
  expect(frames(detail, 200, 0.016)).toBe(0.75);
  // Back on the heavy one: the level it had found, not a new search.
  detail.show("fur");
  expect(detail.frame(0.016)).toBe(dropped);
});

test("the scale stops dropping at its floor", () => {
  const detail = createDetail<string>();
  detail.show("fur");
  expect(frames(detail, 5000, 0.2)).toBeGreaterThan(0.33);
});
