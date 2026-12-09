import type { ArtistHit, TrackCard } from "@ondify/shared";

/** "Damsö — Ipséité" → "damso ipseite": case, accents and punctuation do not count. */
export const normalize = (text: string): string =>
  text
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .trim();

const words = (text: string) => normalize(text).split(" ").filter(Boolean);

/** Every word typed starts a word of the text: "dams" finds "Damso", never "Adamson". */
export function matches(query: string, text: string): boolean {
  const asked = words(query);
  const found = words(text);
  return asked.length > 0 && asked.every((word) => found.some((has) => has.startsWith(word)));
}

/** 3: named exactly that; 2: the name starts with those words; 1: mentions it; 0: unrelated. */
function closeness(query: string, names: string[]): number {
  const asked = normalize(query);
  if (names.some((name) => normalize(name) === asked)) return 3;
  // Whole words: "ninho" does not start "Ninhos Flor".
  if (names.some((name) => `${normalize(name)} `.startsWith(`${asked} `))) return 2;
  return matches(query, names.join(" ")) ? 1 : 0;
}

// What people upload around a known track: it comes after the tracks themselves.
const DERIVED =
  /\b(remix|rmx|beat|beats|instrumental|cover|edit|flip|bootleg|mashup|nightcore|sped|slowed|reverb|karaoke|tribute|freestyle)\b/;
const isDerived = (query: string, title: string) =>
  DERIVED.test(normalize(title)) && !DERIVED.test(normalize(query));

export type TrackHit = { track: TrackCard; plays: number };

const trackCloseness = (query: string, { title, artist }: TrackCard) => {
  const by = artist?.name ?? "";
  return closeness(query, [title, by, `${by} ${title}`, `${title} ${by}`]);
};

/** The tracks that match: originals before remixes and beats, then the closest, then the most
 *  played. A track that features the artist is real music; a beat named after them is not. */
export function rankTracks(query: string, hits: TrackHit[]): TrackHit[] {
  return hits
    .map((hit) => ({
      hit,
      close: trackCloseness(query, hit.track),
      derived: isDerived(query, hit.track.title),
    }))
    .filter(({ close }) => close > 0)
    .sort(
      (a, b) =>
        Number(a.derived) - Number(b.derived) || b.close - a.close || b.hit.plays - a.hit.plays,
    )
    .map(({ hit }) => hit);
}

/** The artists that match, the closest first, then the library's, then the most followed. */
export function rankArtists(query: string, artists: ArtistHit[]): ArtistHit[] {
  return artists
    .map((artist) => ({ artist, close: closeness(query, [artist.name]) }))
    .filter(({ close }) => close > 0)
    .sort(
      (a, b) =>
        b.close - a.close ||
        Number(a.artist.platform !== null) - Number(b.artist.platform !== null) ||
        (b.artist.followers ?? 0) - (a.artist.followers ?? 0),
    )
    .map(({ artist }) => artist);
}

/** The top result, only when it is clearly what was typed: an artist by that name (or whose
 *  name it starts), else a track of that title or by that artist, never a remix or a beat. */
export function bestResult(
  query: string,
  tracks: TrackCard[],
  artists: ArtistHit[],
): { artist: ArtistHit } | { track: TrackCard } | null {
  const [artist] = artists;
  if (artist && closeness(query, [artist.name]) >= 2) return { artist };
  const track = tracks.find(
    (card) => trackCloseness(query, card) >= 2 && !isDerived(query, card.title),
  );
  return track ? { track } : null;
}
