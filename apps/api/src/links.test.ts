import "./test-env";
import { expect, test } from "bun:test";

const { linkStatus, hashToken } = await import("./links");

const now = new Date("2026-12-09T12:00:00Z");
const later = new Date("2026-12-10T12:00:00Z");
const earlier = new Date("2026-12-08T12:00:00Z");

test("a link is valid until it expires", () => {
  expect(linkStatus({ expiresAt: later, usedAt: null, revokedAt: null }, now)).toBe("valid");
  expect(linkStatus({ expiresAt: earlier, usedAt: null, revokedAt: null }, now)).toBe("expired");
  expect(linkStatus({ expiresAt: now, usedAt: null, revokedAt: null }, now)).toBe("expired");
});

test("revoked and used links stay unusable even before expiry", () => {
  expect(linkStatus({ expiresAt: later, usedAt: earlier, revokedAt: null }, now)).toBe("used");
  expect(linkStatus({ expiresAt: later, usedAt: null, revokedAt: earlier }, now)).toBe("revoked");
});

test("only the hash of a token is stored", () => {
  expect(hashToken("abc")).toHaveLength(64);
  expect(hashToken("abc")).not.toContain("abc");
});
