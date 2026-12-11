import "../test-env";
import { expect, test } from "bun:test";

const { faceSvg } = await import("./faces");

test("an account always gets the same face, and two accounts different ones", () => {
  expect(faceSvg("user-1")).toBe(faceSvg("user-1"));
  expect(faceSvg("user-1")).not.toBe(faceSvg("user-2"));
  expect(faceSvg("user-1").startsWith("<svg")).toBe(true);
});
