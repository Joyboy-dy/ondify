import "./test-env";
import { expect, test } from "bun:test";

const { app } = await import("./index");

test("GET /api/health answers ok", async () => {
  const response = await app.handle(new Request("http://localhost/api/health"));
  expect(response.status).toBe(200);
  expect(await response.json()).toEqual({ ok: true });
});

/** The only doors open to a visitor. A route added without its guard fails the test below. */
const OPEN = ["/api/health", "/api/auth/*", "/api/links/:token", "/api/showcase/:slot"];

test("every route but the open ones refuses a visitor without a session", async () => {
  const closed = app.routes.filter((route) => !OPEN.includes(route.path));
  expect(closed.length).toBeGreaterThan(50);
  for (const { method, path } of closed) {
    const url = `http://localhost${path.replace(/:[^/]+/g, "x")}`;
    const response = await app.handle(new Request(url, { method }));
    expect(`${method} ${path}: ${response.status}`).toBe(`${method} ${path}: 401`);
  }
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
