import { expect, test } from "bun:test";
import { app } from "./index";

test("GET /api/health answers ok", async () => {
  const response = await app.handle(new Request("http://localhost/api/health"));
  expect(response.status).toBe(200);
  expect(await response.json()).toEqual({ ok: true });
});
