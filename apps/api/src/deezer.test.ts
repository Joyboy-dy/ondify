import "./test-env";
import { describe, expect, test } from "bun:test";
import { moodProposals, type DeezerGenre, type DeezerPlaylist } from "./deezer";

const cdn = (id: string, size: number) =>
  `https://cdn-images.dzcdn.net/images/misc/${id}/${size}x${size}-000000-80-0-0.jpg`;
const genre = (id: number, name: string, picture = `g${id}`): DeezerGenre => ({
  id,
  name,
  picture_medium: cdn(picture, 250),
  picture_xl: cdn(picture, 1000),
});
const playlist = (title: string): DeezerPlaylist => ({
  title,
  link: `https://www.deezer.com/playlist/${title.length}`,
  picture_medium: cdn(title, 250),
  picture_xl: cdn(title, 1000),
});

describe("moodProposals", () => {
  test("puts the matching genre first, accents aside, and skips genres without a picture", () => {
    const found = moodProposals(
      "Électro",
      [genre(0, "All"), genre(106, "Electro"), genre(132, "Pop"), genre(113, "Dance", "")],
      [playlist("Electro Chill")],
    );
    expect(found.map((proposal) => proposal.label)).toEqual([
      "Genre · Electro",
      "Playlist · Electro Chill",
    ]);
  });

  test("keeps at most twelve proposals", () => {
    const many = Array.from({ length: 20 }, (_, index) => playlist(`Chill ${index}`));
    expect(moodProposals("Chill", [], many)).toHaveLength(12);
  });
});
