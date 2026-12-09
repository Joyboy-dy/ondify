import { describe, expect, test } from "bun:test";
import {
  audioFormatOf,
  formatBytes,
  formatDuration,
  roomLeft,
  titleFromFileName,
  wasConverted,
} from "./library";

describe("library helpers", () => {
  test("audioFormatOf reads the extension, any case, and refuses the rest", () => {
    expect(audioFormatOf("Nuit-Claire.WAV")).toBe("wav");
    expect(audioFormatOf("a.b.flac")).toBe("flac");
    expect(audioFormatOf("cover.jpg")).toBeNull();
    expect(audioFormatOf("wav")).toBeNull();
    expect(audioFormatOf("xwav")).toBeNull();
    expect(audioFormatOf("Live.OPUS")).toBe("opus");
  });

  test("wasConverted compares what was sent with what listeners receive", () => {
    expect(wasConverted({ sourceBytes: 50, audioBytes: 50 })).toBe(false);
    expect(wasConverted({ sourceBytes: 50, audioBytes: 12 })).toBe(true);
    expect(wasConverted({ sourceBytes: 50, audioBytes: null })).toBe(false);
  });

  test("titleFromFileName drops the extension and separators", () => {
    expect(titleFromFileName("heures-lentes_master.wav")).toBe("heures lentes master");
    expect(titleFromFileName(".wav")).toBe(".wav");
  });

  test("formatDuration rounds to the second and shows hours only when needed", () => {
    expect(formatDuration(188_400)).toBe("3:08");
    expect(formatDuration(59_600)).toBe("1:00");
    expect(formatDuration(3_765_000)).toBe("1:02:45");
    expect(formatDuration(-5)).toBe("0:00");
  });

  test("formatBytes speaks French units in base 1024", () => {
    expect(formatBytes(0)).toBe("0 o");
    expect(formatBytes(512)).toBe("512 o");
    expect(formatBytes(1536)).toBe("1,5 Ko");
    expect(formatBytes(7.2 * 1024 ** 3)).toBe("7,2 Go");
    expect(formatBytes(10 * 1024 ** 3)).toBe("10 Go");
  });

  test("roomLeft never shows a negative space, even over the quota", () => {
    expect(roomLeft({ usedBytes: 1536, quotaBytes: 1024 })).toBe("il reste 0 o sur les 1 Ko");
  });
});
