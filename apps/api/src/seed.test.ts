import "./test-env";
import { expect, test } from "bun:test";

const { assertNotProduction } = await import("./seed");

test("the development seed refuses production", () => {
  expect(() => assertNotProduction("production")).toThrow();
  expect(() => assertNotProduction("development")).not.toThrow();
});
