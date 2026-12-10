import { expect, test } from "bun:test";
import { safeRedirect, signOut } from "./api";

test("a sign-out the server did not get is not taken for done", async () => {
  const real = globalThis.fetch;
  const answer = (reply: () => Promise<Response>) => {
    globalThis.fetch = Object.assign(reply, { preconnect: real.preconnect });
    return signOut();
  };
  try {
    expect(await answer(async () => new Response("{}"))).toBe(true);
    expect(await answer(async () => new Response(null, { status: 401 }))).toBe(true);
    expect(await answer(async () => new Response(null, { status: 502 }))).toBe(false);
    expect(await answer(() => Promise.reject(new TypeError("offline")))).toBe(false);
  } finally {
    globalThis.fetch = real;
  }
});

test("a sign-in only redirects inside the app", () => {
  expect(safeRedirect("/admin/invitations")).toBe("/admin/invitations");
  expect(safeRedirect("//evil.example")).toBe("/");
  expect(safeRedirect("/\\evil.example")).toBe("/");
  expect(safeRedirect("https://evil.example")).toBe("/");
  expect(safeRedirect(undefined)).toBe("/");
});
