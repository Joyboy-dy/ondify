import { describe, expect, test } from "bun:test";
import { hasPicture, rankDeezerArtists } from "./deezer";

const photo = (id: string) => `https://cdn-images.dzcdn.net/images/artist/${id}/1000x1000.jpg`;

describe("rankDeezerArtists", () => {
  test("puts the exact name first, then the most followed, and drops missing photos", () => {
    const ranked = rankDeezerArtists("Damsö", [
      { name: "Damso Tribute", picture_xl: photo("a"), nb_fan: 900_000 },
      { name: "Damso", picture_xl: photo("b"), nb_fan: 12 },
      { name: "DAMSO", picture_xl: photo("c"), nb_fan: 3_000_000 },
      { name: "Damso", picture_xl: "https://cdn-images.dzcdn.net/images/artist//1000x1000.jpg" },
    ]);
    expect(ranked.map((r) => [r.artist.picture_xl, r.exact])).toEqual([
      [photo("c"), true],
      [photo("b"), true],
      [photo("a"), false],
    ]);
  });

  test("tells a real picture from Deezer's empty one", () => {
    expect(hasPicture(photo("x"))).toBe(true);
    expect(hasPicture("https://cdn-images.dzcdn.net/images/misc//250x250.jpg")).toBe(false);
    expect(hasPicture(undefined)).toBe(false);
  });
});
