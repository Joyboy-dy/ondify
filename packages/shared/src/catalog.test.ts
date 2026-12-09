import { expect, test } from "bun:test";
import { clampPage, libraryQuerySchema } from "./catalog";

test("clampPage keeps the page inside the list", () => {
  expect(clampPage(1, 0)).toBe(1);
  expect(clampPage(3, 120, 50)).toBe(3);
  expect(clampPage(9, 120, 50)).toBe(3);
  expect(clampPage(0, 120, 50)).toBe(1);
});

test("a hand-edited address falls back to the defaults", () => {
  expect(libraryQuerySchema.parse({ page: "abc", etat: "nope", q: "  nuit " })).toEqual({
    page: 1,
    etat: "tous",
    q: "nuit",
  });
  expect(libraryQuerySchema.parse({})).toEqual({});
  expect(libraryQuerySchema.parse({ page: "2" })).toEqual({ page: 2 });
});
