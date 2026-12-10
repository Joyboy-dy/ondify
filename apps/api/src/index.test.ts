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

test("a body that is not a file is refused past 1 MB, before it is read", async () => {
  const post = (path: string, headers: Record<string, string>) =>
    app.handle(
      new Request(`http://localhost/api/${path}`, {
        method: "POST",
        headers: { "content-type": "application/json", ...headers },
        body: "{}",
      }),
    );
  for (const path of ["admin/invitations", "auth/sign-in/email"]) {
    expect((await post(path, { "content-length": "2000000" })).status).toBe(413);
    expect((await post(path, { "transfer-encoding": "chunked" })).status).toBe(413);
  }
  // A small one goes on to the usual checks, and so does a file, whatever its size.
  expect((await post("admin/invitations", { "content-length": "2" })).status).toBe(401);
  for (const path of ["admin/imports", "admin/tracks/x/cover/file"]) {
    expect((await post(path, { "content-length": "2000000" })).status).toBe(401);
  }
});

test("audio and lyrics are refused to a visitor without a session", async () => {
  for (const path of ["audio", "lyrics"]) {
    const response = await app.handle(new Request(`http://localhost/api/tracks/x/${path}`));
    expect(response.status).toBe(401);
  }
});
