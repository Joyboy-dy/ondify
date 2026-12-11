import { describe, expect, test } from "bun:test";
import { MEDIA_PATH, MEDIA_TICKET_TTL_MS, issueMediaTicket, readMediaTicket } from "./media-ticket";

const SECRET = "a-secret-long-enough-for-better-auth-0001";

describe("media tickets", () => {
  test("a ticket opens media for its account until it expires", () => {
    const { ticket, expiresAt } = issueMediaTicket("user1", SECRET, 1000);
    expect(expiresAt).toBe(1000 + MEDIA_TICKET_TTL_MS);
    expect(readMediaTicket(ticket, SECRET, 2000)).toBe("user1");
    expect(readMediaTicket(ticket, SECRET, expiresAt)).toBeNull();
  });

  test("a changed account, expiry or secret is refused", () => {
    const { ticket } = issueMediaTicket("user1", SECRET, 1000);
    const [, expiry, signature] = ticket.split(".");
    expect(readMediaTicket(`user2.${expiry}.${signature}`, SECRET, 2000)).toBeNull();
    expect(readMediaTicket(`user1.${Number(expiry) * 2}.${signature}`, SECRET, 2000)).toBeNull();
    expect(readMediaTicket(ticket, `${SECRET}x`, 2000)).toBeNull();
    expect(readMediaTicket("user1", SECRET, 2000)).toBeNull();
    expect(readMediaTicket(`${ticket}.more`, SECRET, 2000)).toBeNull();
  });

  test("only the audio and images accept one", () => {
    expect(MEDIA_PATH.test("/api/images/abc")).toBe(true);
    expect(MEDIA_PATH.test("/api/tracks/abc/audio")).toBe(true);
    expect(MEDIA_PATH.test("/api/faces/abc")).toBe(true);
    expect(MEDIA_PATH.test("/api/tracks/abc/lyrics")).toBe(false);
    expect(MEDIA_PATH.test("/api/playlists")).toBe(false);
  });
});
