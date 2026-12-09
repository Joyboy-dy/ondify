import "../test-env";
import { expect, test } from "bun:test";

const { keptBy, readableBy } = await import("./collection");

test("someone else's playlist opens and stays in a library only while it is shared", () => {
  const shared = { sharedAt: { not: null } };
  expect(readableBy("me")).toEqual({ OR: [{ ownerId: "me" }, shared] });
  expect(keptBy("me")).toEqual({
    OR: [{ ownerId: "me" }, { ...shared, saves: { some: { userId: "me" } } }],
  });
});
