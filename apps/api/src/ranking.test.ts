import { describe, expect, test } from "bun:test";
import type { ArtistHit, TrackCard } from "@ondify/shared";
import { bestResult, matches, rankArtists, rankTracks } from "./ranking";

const track = (title: string, artist: string): TrackCard => ({
  id: `${artist}-${title}`,
  title,
  artist: { id: artist, name: artist },
  cover: null,
  durationMs: 1000,
  isAi: false,
});

const artist = (name: string, followers: number, platform: ArtistHit["platform"] = "audius") => ({
  id: name,
  name,
  photo: null,
  trackCount: 3,
  platform,
  followers,
});

describe("search ranking", () => {
  test("words match from their start, without case or accents", () => {
    expect(matches("dams", "Damsö")).toBe(true);
    expect(matches("damso", "Elliot Adamson")).toBe(false);
    expect(matches("silence damso", "Damso - Silence")).toBe(true);
  });

  test("originals first, the closest, then the most played", () => {
    const ranked = rankTracks("damso", [
      { track: track("Once upon a chord", "Adam Gill"), plays: 48_000 },
      { track: track("DAMSO BEAT", "korbe"), plays: 525 },
      { track: track("Macarena", "Damso"), plays: 300 },
      { track: track("Bruxelles vie", "Damso"), plays: 900 },
      { track: track("God Bless (feat. Damso)", "Hamza"), plays: 5_000 },
    ]).map((hit) => hit.track.title);
    expect(ranked).toEqual(["Bruxelles vie", "Macarena", "God Bless (feat. Damso)", "DAMSO BEAT"]);
  });

  test("a remix asked for is not pushed down", () => {
    const ranked = rankTracks("silence remix", [
      { track: track("Silence (remix)", "aelx"), plays: 10 },
      { track: track("Silence", "aelx"), plays: 900 },
    ]).map((hit) => hit.track.title);
    expect(ranked).toEqual(["Silence (remix)"]);
  });

  test("artists: the exact name, then the library, then the most followed", () => {
    const ranked = rankArtists("nina", [
      artist("Nina Rose", 9_000),
      artist("Nina", 10),
      artist("Nina Blue", 50, null),
      artist("Marina", 99_000),
    ]).map((hit) => hit.name);
    expect(ranked).toEqual(["Nina", "Nina Blue", "Nina Rose"]);
  });

  test("a top result only for a clear match, never a beat", () => {
    expect(bestResult("damso", [track("DAMSO BEAT", "korbe")], [])).toBeNull();
    expect(bestResult("macarena", [track("Macarena", "Damso")], [])).toEqual({
      track: track("Macarena", "Damso"),
    });
    expect(bestResult("adam", [], [artist("Adam Gill", 5)])).toEqual({
      artist: artist("Adam Gill", 5),
    });
    expect(bestResult("ninho", [track("Ninhos Flor", "Ana")], [])).toBeNull();
  });
});
