import "./test-env";
import { expect, test } from "bun:test";

const { audibleBy, listedFor } = await import("./cards");

test("listeners hear published tracks only, admins every converted one", () => {
  expect(audibleBy("listener")).toEqual({ status: "READY", publishedAt: { not: null } });
  expect(audibleBy("admin")).toEqual({ status: "READY" });
  expect(audibleBy("superadmin")).toEqual({ status: "READY" });
});

test("listeners never list a track kept for the team; the team lists it, never an unsaved sheet", () => {
  expect(listedFor("listener")).toEqual({ status: "READY", publishedAt: { not: null } });
  const team = {
    status: "READY" as const,
    OR: [{ publishedAt: { not: null } }, { license: { not: null } }],
  };
  expect(listedFor("admin")).toEqual(team);
  expect(listedFor("superadmin")).toEqual(team);
});
