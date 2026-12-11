import { describe, expect, test } from "bun:test";
import type { ArtistRow, TrackCard } from "@ondify/shared";
import { bestResult, matches, rankArtists, rankTracks } from "./ranking";

const track = (title: string, artist: string): TrackCard => ({
  id: `${artist}-${title}`,
  title,
  artist: { id: artist, name: artist },
  team: false,
  cover: null,
  durationMs: 1000,
  isAi: false,
});

const artist = (name: string, trackCount: number): ArtistRow => ({
  id: name,
  name,
  photo: null,
  trackCount,
});

describe("search ranking", () => {
  test("words match from their start, without case or accents", () => {
    expect(matches("dams", "Damsö")).toBe(true);
    expect(matches("damso", "Elliot Adamson")).toBe(false);
    expect(matches("silence damso", "Damso - Silence")).toBe(true);
  });

  test("ligatures fold like in the database, and signs alone match nothing", () => {
    expect(matches("coeur", "Cœur de pirate")).toBe(true);
    expect(rankTracks("coeur", [track("Cœur", "Clara Luciani")])).toHaveLength(1);
    expect(rankArtists("strasse", [artist("Straße", 2)])).toHaveLength(1);
    expect(rankTracks("??", [track("Sans artiste", "")])).toEqual([]);
  });

  test("originals first, then the closest, newest first among equals", () => {
    const ranked = rankTracks("damso", [
      track("Once upon a chord", "Adam Gill"),
      track("DAMSO BEAT", "korbe"),
      track("God Bless (feat. Damso)", "Hamza"),
      track("Macarena", "Damso"),
      track("Bruxelles vie", "Damso"),
    ]).map((found) => found.title);
    expect(ranked).toEqual(["Macarena", "Bruxelles vie", "God Bless (feat. Damso)", "DAMSO BEAT"]);
  });

  test("a remix asked for is not pushed down", () => {
    const ranked = rankTracks("silence remix", [
      track("Silence (remix)", "aelx"),
      track("Silence", "aelx"),
    ]).map((found) => found.title);
    expect(ranked).toEqual(["Silence (remix)"]);
  });

  test("artists: the exact name, then those with the most tracks", () => {
    const ranked = rankArtists("nina", [
      artist("Nina Rose", 2),
      artist("Nina", 1),
      artist("Nina Blue", 9),
      artist("Marina", 40),
    ]).map((found) => found.name);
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
