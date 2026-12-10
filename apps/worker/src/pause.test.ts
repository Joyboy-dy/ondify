import { expect, test } from "bun:test";
import { givesUp, MAX_ATTEMPTS, nextPause, waitedTooLong } from "./pause";

test("a pause doubles while the platform asks to wait, and ends once a job goes through", () => {
  const minutes = [true, true, true, true, true, true].reduce<number[]>(
    (seen, asked) => [...seen, nextPause((seen.at(-1) ?? 0) * 60_000, asked) / 60_000],
    [],
  );
  expect(minutes).toEqual([1, 2, 4, 8, 16, 16]);
  expect(nextPause(16 * 60_000, false)).toBe(0);
});

test("an import kept waiting by the platform gives up after a day, not before", () => {
  const made = new Date("2026-12-10T00:00:00Z");
  expect(waitedTooLong(made, made.getTime() + 23 * 3_600_000)).toBe(false);
  expect(waitedTooLong(made, made.getTime() + 25 * 3_600_000)).toBe(true);
});

test("a job gives up on a hopeless error, on its last try, or after a day of being turned away", () => {
  const made = new Date("2026-12-10T00:00:00Z");
  const soon = made.getTime() + 3_600_000;
  const job = (attempts: number) => ({ attempts, createdAt: made });
  expect(givesUp(job(1), true, false, soon)).toBe(true);
  expect(givesUp(job(MAX_ATTEMPTS - 1), false, false, soon)).toBe(false);
  expect(givesUp(job(MAX_ATTEMPTS), false, false, soon)).toBe(true);
  // Turned away by the platform: the number of tries no longer matters, only the wait.
  expect(givesUp(job(MAX_ATTEMPTS + 3), false, true, soon)).toBe(false);
  expect(givesUp(job(1), false, true, made.getTime() + 25 * 3_600_000)).toBe(true);
});
