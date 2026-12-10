import { describe, expect, test } from "bun:test";
import {
  artistFromTags,
  genreFromTag,
  keepsItsAudio,
  parseProbe,
  progressFrom,
  rewrapsItsAudio,
} from "./media";

describe("media", () => {
  test("parseProbe finds the audio codec, the cover and the tags in any case", () => {
    const probe = parseProbe({
      streams: [
        { codec_type: "audio", codec_name: "flac", tags: { TITLE: "Nuit claire", ARTIST: " " } },
        { codec_type: "video", codec_name: "mjpeg", disposition: { attached_pic: 1 } },
      ],
      format: { duration: "212.5", tags: { album: "Heures lentes" } },
    });
    expect(probe).toEqual({
      durationMs: 212_500,
      codec: "flac",
      tags: { title: "Nuit claire", album: "Heures lentes" },
      cover: "mjpeg",
      film: false,
    });
  });

  test("genreFromTag finds the admin's genre inside the file's tag", () => {
    const genres = [{ name: "Rap" }, { name: "Électro" }, { name: "R&B" }];
    expect(genreFromTag("Hip-Hop/Rap", genres)).toEqual({ name: "Rap" });
    expect(genreFromTag(" electro ", genres)).toEqual({ name: "Électro" });
    expect(genreFromTag("Rapide", genres)).toBeNull();
    expect(genreFromTag(undefined, genres)).toBeNull();
  });

  test("parseProbe without audio nor duration", () => {
    expect(parseProbe({ streams: [], format: {} })).toEqual({
      durationMs: null,
      codec: null,
      tags: {},
      cover: null,
      film: false,
    });
  });

  test("only MP3 and AAC in M4A keep their audio", () => {
    expect(keepsItsAudio("mp3", "mp3")).toBe(true);
    expect(keepsItsAudio("m4a", "aac")).toBe(true);
    expect(keepsItsAudio("m4a", "alac")).toBe(false);
    expect(keepsItsAudio("wav", "pcm_s16le")).toBe(false);
    expect(keepsItsAudio("wav", "mp3")).toBe(false);
    expect(keepsItsAudio("mp4", "aac")).toBe(true);
    expect(keepsItsAudio("aac", "aac")).toBe(false);
    expect(keepsItsAudio("ogg", "vorbis")).toBe(false);
    expect(rewrapsItsAudio("aac", "aac")).toBe(true);
    expect(rewrapsItsAudio("m4a", "alac")).toBe(false);
  });

  test("a clip keeps its sound, not its picture", () => {
    const clip = parseProbe({
      streams: [
        { codec_type: "video", codec_name: "h264" },
        { codec_type: "audio", codec_name: "aac" },
      ],
    });
    expect(clip.film).toBe(true);
    expect(keepsItsAudio("mp4", "aac", clip.film)).toBe(false);
    // Its AAC is copied into an M4A, not encoded again.
    expect(rewrapsItsAudio("mp4", "aac", clip.film)).toBe(true);
    expect(rewrapsItsAudio("mp4", "mp3", clip.film)).toBe(false);
    // A cover is a still picture, not a film.
    const song = parseProbe({
      streams: [
        { codec_type: "audio", codec_name: "aac" },
        { codec_type: "video", codec_name: "mjpeg", disposition: { attached_pic: 1 } },
      ],
    });
    expect(song.film).toBe(false);
  });

  test("progressFrom reads out_time_us against the duration, capped below 100", () => {
    expect(progressFrom("out_time_us=45000000", 100_000)).toBe(45);
    expect(progressFrom("out_time_us=999000000", 100_000)).toBe(99);
    expect(progressFrom("speed=1.2x", 100_000)).toBeNull();
    expect(progressFrom("out_time_us=1000", null)).toBeNull();
  });
});

describe("artistFromTags", () => {
  test("prefers the main artist, and drops YouTube's channel suffixes", () => {
    expect(artistFromTags({ artist: "Damso, Hamza", album_artist: "Damso" })).toBe("Damso");
    expect(artistFromTags({ artist: "DamsoVEVO" })).toBe("Damso");
    expect(artistFromTags({ artist: "Aya Nakamura - Topic" })).toBe("Aya Nakamura");
    expect(artistFromTags({ artist: "VEVO" })).toBe("VEVO");
    expect(artistFromTags({ title: "Sans artiste" })).toBeNull();
  });
});
