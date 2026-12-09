import { expect, test } from "bun:test";
import { canManageUser, invitableRoles, toRole } from "./auth";

test("only the owner invites admins", () => {
  expect(invitableRoles("superadmin")).toEqual(["listener", "admin"]);
  expect(invitableRoles("admin")).toEqual(["listener"]);
  expect(invitableRoles("listener")).toEqual([]);
});

test("nobody manages the owner; admins manage listeners only", () => {
  expect(canManageUser("superadmin", "superadmin")).toBe(false);
  expect(canManageUser("superadmin", "admin")).toBe(true);
  expect(canManageUser("admin", "admin")).toBe(false);
  expect(canManageUser("admin", "listener")).toBe(true);
  expect(canManageUser("listener", "listener")).toBe(false);
});

test("an unknown stored role is treated as a listener", () => {
  expect(toRole("root")).toBe("listener");
  expect(toRole(null)).toBe("listener");
});
