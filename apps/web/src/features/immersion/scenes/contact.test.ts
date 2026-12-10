import { expect, test } from "bun:test";
import { Quaternion, Vector4 } from "three";
import { collide, pose, ring, solid } from "./contact";

const still = new Quaternion();
const ball = (radius: number, mass: number) => {
  const body = solid([new Vector4(0, 0, 0, radius)], mass);
  pose(body, still, 1);
  return body;
};

test("two solids that overlap are pushed apart, the lighter one further, and bounce", () => {
  const light = ball(1, 1);
  const heavy = ball(1, 3);
  heavy.at.set(1.5, 0, 0);
  light.speed.set(1, 0, 0);
  expect(collide(light, heavy)).toBe(true);
  expect(heavy.at.x - light.at.x).toBeCloseTo(2);
  expect(-light.at.x).toBeCloseTo(3 * (heavy.at.x - 1.5));
  expect(heavy.speed.x - light.speed.x).toBeGreaterThan(0);
  expect(collide(light, heavy)).toBe(false);
});

test("a small ball passes through a ring's hole, and is stopped by the ring itself", () => {
  const hoop = solid(ring(0.7, 0.26, 14), 1);
  pose(hoop, still, 1);
  const bead = ball(0.3, 1);
  expect(collide(hoop, bead)).toBe(false);
  bead.at.set(0.7, 0, 0.4);
  expect(collide(hoop, bead)).toBe(true);
  expect(bead.at.z).toBeGreaterThan(0.4);
});
