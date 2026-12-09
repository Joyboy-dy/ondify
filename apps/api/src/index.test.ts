import "./test-env";
import { expect, test } from "bun:test";

const { app } = await import("./index");

test("GET /api/health answers ok", async () => {
  const response = await app.handle(new Request("http://localhost/api/health"));
  expect(response.status).toBe(200);
  expect(await response.json()).toEqual({ ok: true });
});

test("admin routes refuse a visitor without a session", async () => {
  const response = await app.handle(new Request("http://localhost/api/admin/members"));
  expect(response.status).toBe(401);
});

test("audio and lyrics are refused to a visitor without a session", async () => {
  for (const path of ["audio", "lyrics"]) {
    const response = await app.handle(new Request(`http://localhost/api/tracks/x/${path}`));
    expect(response.status).toBe(401);
  }
});
