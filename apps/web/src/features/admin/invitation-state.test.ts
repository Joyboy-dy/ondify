import { expect, test } from "bun:test";
import type { InvitationRow } from "@ondify/shared";
import { invitationState } from "./invitation-state";

const now = new Date("2026-12-09T12:00:00Z");
const row = (patch: Partial<InvitationRow>): InvitationRow => ({
  id: "l1",
  role: "listener",
  createdAt: "2026-12-08T12:00:00Z",
  expiresAt: "2026-12-15T12:00:00Z",
  usedAt: null,
  usedByName: null,
  revokedAt: null,
  ...patch,
});

test("a waiting link can still be revoked", () => {
  expect(invitationState(row({}), now)).toMatchObject({ tone: "pending", open: true });
});

test("a used link names who joined", () => {
  const state = invitationState(row({ usedAt: "2026-12-09T08:00:00Z", usedByName: "Maëlle" }), now);
  expect(state).toMatchObject({ tone: "used", open: false });
  expect(state.text).toContain("Maëlle");
});

test("revoked wins over expired, and an expired link is closed", () => {
  const expired = { expiresAt: "2026-12-01T12:00:00Z" };
  expect(
    invitationState(row({ ...expired, revokedAt: "2026-11-30T12:00:00Z" }), now).text,
  ).toStartWith("Révoqué");
  expect(invitationState(row(expired), now)).toMatchObject({
    text: "Expiré sans avoir servi",
    open: false,
  });
});
