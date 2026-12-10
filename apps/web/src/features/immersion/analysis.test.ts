import { expect, test } from "bun:test";
import { BANDS, createListener, toBands } from "./analysis";

const RATE = 48000;
const BINS = 1024;
const FRAME = 1 / 60;

/** A spectrum with the bass (under 160 Hz) at one level and everything else at another. */
function spectrum(bass: number, rest: number) {
  const bytes = new Uint8Array(BINS);
  const edge = Math.round((160 / (RATE / 2)) * BINS);
  bytes.fill(bass, 0, edge);
  bytes.fill(rest, edge);
  return bytes;
}

/** Plays `seconds` of frames and counts the beats heard. */
function beats(
  step: ReturnType<typeof createListener>,
  seconds: number,
  frame: (t: number) => Uint8Array,
) {
  let count = 0;
  for (let t = 0; t < seconds; t += FRAME) if (step(frame(t), FRAME).beat === 1) count += 1;
  return count;
}

test("a steady sound has no beat", () => {
  const step = createListener(RATE, BINS);
  beats(step, 1, () => spectrum(180, 90));
  expect(beats(step, 4, () => spectrum(180, 90))).toBe(0);
});

test("a kick twice a second gives about two beats a second", () => {
  const step = createListener(RATE, BINS);
  const kick = (t: number) => spectrum(t % 0.5 < 0.05 ? 230 : 70, 90);
  beats(step, 2, kick);
  const heard = beats(step, 8, kick);
  expect(heard).toBeGreaterThanOrEqual(14);
  expect(heard).toBeLessThanOrEqual(17);
});

test("the mood rises with a loud song and settles in silence", () => {
  const step = createListener(RATE, BINS);
  let feel = step(spectrum(0, 0), FRAME);
  for (let t = 0; t < 10; t += FRAME) feel = step(spectrum(220, 160), FRAME);
  expect(feel.energy).toBeGreaterThan(0.6);
  for (let t = 0; t < 20; t += FRAME) feel = step(spectrum(0, 0), FRAME);
  expect(feel.energy).toBeLessThan(0.05);
  expect(feel.bass).toBeLessThan(0.001);
});

test("the bands put a low note on the left and leave the highs dark", () => {
  const bytes = new Uint8Array(BINS);
  bytes[Math.round((100 / (RATE / 2)) * BINS)] = 200;
  const bands = new Uint8Array(BANDS);
  toBands(bytes, RATE, bands);
  const loudest = bands.indexOf(Math.max(...bands));
  // 100 Hz sits about a sixth of the way from 40 Hz to 16 kHz, on a scale of octaves.
  expect(loudest).toBeGreaterThan(7);
  expect(loudest).toBeLessThan(13);
  expect(Math.max(...bands.slice(32))).toBe(0);
});
