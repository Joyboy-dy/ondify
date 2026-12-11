import "../test-env";
import { expect, test } from "bun:test";

const { showcaseRoutes } = await import("./showcase");

test("only the first few covers open without an account", async () => {
  for (const slot of ["3", "-1", "x", "1.5", "01"]) {
    const response = await showcaseRoutes.handle(
      new Request(`http://ondify.test/showcase/${slot}`),
    );
    expect(response.status).toBe(404);
  }
});
