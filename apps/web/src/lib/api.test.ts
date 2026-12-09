import { expect, test } from "bun:test";
import { safeRedirect } from "./api";

test("a sign-in only redirects inside the app", () => {
  expect(safeRedirect("/admin/invitations")).toBe("/admin/invitations");
  expect(safeRedirect("//evil.example")).toBe("/");
  expect(safeRedirect("/\\evil.example")).toBe("/");
  expect(safeRedirect("https://evil.example")).toBe("/");
  expect(safeRedirect(undefined)).toBe("/");
});
