import "../test-env";
import { expect, test } from "bun:test";

const { audibleBy } = await import("./listen");

test("listeners hear published tracks only, admins every converted one", () => {
  expect(audibleBy("listener")).toEqual({ status: "READY", publishedAt: { not: null } });
  expect(audibleBy("admin")).toEqual({ status: "READY" });
  expect(audibleBy("superadmin")).toEqual({ status: "READY" });
});
