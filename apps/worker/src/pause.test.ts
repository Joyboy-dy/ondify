import { expect, test } from "bun:test";
import { nextPause } from "./pause";

test("a pause doubles while the platform asks to wait, and ends once a job goes through", () => {
  const minutes = [true, true, true, true, true, true].reduce<number[]>(
    (seen, asked) => [...seen, nextPause((seen.at(-1) ?? 0) * 60_000, asked) / 60_000],
    [],
  );
  expect(minutes).toEqual([1, 2, 4, 8, 16, 16]);
  expect(nextPause(16 * 60_000, false)).toBe(0);
});
