import { expect, test } from "bun:test";
import { dominantTone } from "./ambient-tone";

const picture = (...pixels: [number, number, number, number][]) => pixels.flat();
const channels = (hex: string) => [1, 3, 5].map((at) => parseInt(hex.slice(at, at + 2), 16));

test("a mostly red picture gives a dark red", () => {
  const tone = dominantTone(
    picture(
      ...Array<[number, number, number, number]>(30).fill([220, 40, 30, 255]),
      [20, 20, 200, 255],
    ),
  );
  const [r = 0, g = 0, b = 0] = channels(tone ?? "");
  expect(r).toBeGreaterThan(g);
  expect(r).toBeGreaterThan(b);
  expect(r).toBeLessThan(220);
});

test("a grey picture, or one with only a speck of colour, gives a grey", () => {
  const greys = Array<[number, number, number, number]>(40).fill([120, 120, 120, 255]);
  for (const tone of [
    dominantTone(picture(...greys)),
    dominantTone(picture(...greys, [255, 0, 0, 255])),
  ]) {
    const [r, g, b] = channels(tone ?? "");
    expect(r).toBe(g);
    expect(g).toBe(b);
  }
});

test("nothing visible gives no tone", () => {
  expect(dominantTone(picture([255, 0, 0, 0], [0, 255, 0, 10]))).toBeNull();
  expect(dominantTone([])).toBeNull();
});
