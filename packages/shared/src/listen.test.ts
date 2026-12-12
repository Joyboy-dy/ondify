import { describe, expect, test } from "bun:test";
import { NEWS_REACH_MS, newsSince } from "./listen";

describe("newsSince", () => {
  const now = new Date("2026-12-12T12:00:00.000Z");

  test("a first ask, or a date that makes no sense, starts nothing", () => {
    expect(newsSince(undefined, now)).toBeNull();
    expect(newsSince("not a date", now)).toBeNull();
    expect(newsSince("2026-12-13T00:00:00.000Z", now)).toBeNull();
  });

  test("a recent date is kept, an old one brought back to the last week", () => {
    expect(newsSince("2026-12-12T11:00:00.000Z", now)?.toISOString()).toBe(
      "2026-12-12T11:00:00.000Z",
    );
    expect(newsSince("2026-01-01T00:00:00.000Z", now)?.getTime()).toBe(
      now.getTime() - NEWS_REACH_MS,
    );
  });
});
