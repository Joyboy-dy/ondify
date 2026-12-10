import { expect, test } from "bun:test";
import { SCENES, createDirector, pickScene } from "./choose";

test("a quiet song gets a calm scene, a loud one a lively scene, never the one on screen", () => {
  for (let seed = 0; seed < 1; seed += 0.05) {
    expect(["aurora", "ink", "silk"]).toContain(pickScene(seed, 0.05, null, false));
    expect(["silk", "ring", "ridges", "stars"]).toContain(pickScene(seed, 0.9, null, false));
    expect(pickScene(seed, 0.9, "stars", false)).not.toBe("stars");
    expect(pickScene(seed, 0.9, null, true)).not.toBe("stars");
  }
});

test("a new song gets its scene after a few seconds, a long one moves on now and then", () => {
  const director = createDirector(0.3, false);
  const first = director.scene;
  director.song(0.8);
  expect(director.step(5, 0.9)).toBeNull();
  const second = director.step(1.5, 0.9);
  expect(second).not.toBeNull();
  expect(second).not.toBe(first);
  expect(director.step(100, 0.9)).toBeNull();
  expect(director.step(60, 0.9)).not.toBeNull();
});

test("the listener's choice holds until the next song", () => {
  const director = createDirector(0.3, false);
  director.song(0.6);
  const before = director.scene;
  const chosen = director.skip();
  expect(chosen).toBe(SCENES[(SCENES.indexOf(before) + 1) % SCENES.length] ?? "silk");
  expect(director.step(10, 0.5)).toBeNull();
  expect(director.step(200, 0.5)).toBeNull();
  expect(director.scene).toBe(chosen);
  director.song(0.9);
  expect(director.step(7, 0.5)).not.toBeNull();
});
