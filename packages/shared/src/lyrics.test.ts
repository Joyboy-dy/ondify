import { describe, expect, test } from "bun:test";
import { formatStamp, lineAt, parseLyrics, writeLyrics } from "./lyrics";

describe("parseLyrics", () => {
  test("keeps sung lines of plain lyrics and drops section marks", () => {
    const lines = parseLyrics("[Couplet 1]\nLa ville dort\n\n[Chorus]\n(Ooh)\nReste encore\n");
    expect(lines).toEqual([
      { timeMs: null, text: "La ville dort" },
      { timeMs: null, text: "(Ooh)" },
      { timeMs: null, text: "Reste encore" },
    ]);
  });

  test("reads LRC stamps, metadata and repeated lines", () => {
    const lines = parseLyrics(
      "[ar:Mira Sol]\n[00:12.40]Un\n[00:20.5][01:02.05]Refrain\r\n[00:30]Deux",
    );
    expect(lines).toEqual([
      { timeMs: 12_400, text: "Un" },
      { timeMs: 20_500, text: "Refrain" },
      { timeMs: 30_000, text: "Deux" },
      { timeMs: 62_050, text: "Refrain" },
    ]);
  });
});

test("formatStamp and writeLyrics round trip", () => {
  expect(formatStamp(67_254)).toBe("01:07.25");
  const lines = [
    { timeMs: 1_000, text: "Un" },
    { timeMs: 61_990, text: "Deux" },
  ];
  expect(writeLyrics(lines)).toBe("[00:01.00]Un\n[01:01.99]Deux");
  expect(parseLyrics(writeLyrics(lines))).toEqual(lines);
  expect(
    writeLyrics([
      { timeMs: null, text: "Un" },
      { timeMs: 5, text: "Deux" },
    ]),
  ).toBe("Un\n[00:00.01]Deux");
});

test("lineAt finds the line being sung", () => {
  const lines = [
    { timeMs: 1_000, text: "a" },
    { timeMs: 5_000, text: "b" },
    { timeMs: 9_000, text: "c" },
  ];
  expect(lineAt(lines, 0)).toBe(-1);
  expect(lineAt(lines, 1_000)).toBe(0);
  expect(lineAt(lines, 8_999)).toBe(1);
  expect(lineAt(lines, 60_000)).toBe(2);
  expect(lineAt([], 10)).toBe(-1);
});
