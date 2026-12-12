import type { ArtistRow, CategoryRow, ImageView } from "./catalog";
import type { PlaylistRow } from "./collection";

/** A published track as listeners see it, in lists and in the player. */
export type TrackCard = {
  id: string;
  title: string;
  artist: { id: string; name: string } | null;
  cover: ImageView | null;
  durationMs: number;
  isAi: boolean;
  /** Kept from listeners: only the admin team sees and hears it. */
  team: boolean;
};

/** The line under a title: the artist, or what is known without one. */
export const trackSubtitle = (track: Pick<TrackCard, "artist" | "isAi">) =>
  track.artist?.name ?? (track.isAi ? "Généré par IA" : "Artiste inconnu");

/** "Aucun morceau", "1 morceau", "3 morceaux". */
export const trackCount = (count: number) =>
  count === 0 ? "Aucun morceau" : count === 1 ? "1 morceau" : `${count} morceaux`;

/** A cover in a mosaic or a tile, drawn from `id` when there is no picture. */
export type CoverRef = { id: string; cover: ImageView | null };

/** A category with its latest covers: without a chosen picture, its tile shows them. */
export type ShelfCategory = CategoryRow & { covers: CoverRef[] };

/** A genre tile: the picture chosen in the admin, else the cover of its latest track. */
export type GenreTile = { id: string; name: string; trackCount: number; cover: CoverRef };

/** How many of each kind the sidebar shows; past that it links to the whole library. */
export const SHELF_LIMIT = 20;

/** The sidebar: the listener's playlists and liked tracks, then the categories and artists that
 *  have something to play, the first SHELF_LIMIT of each, with how many there are in all. */
export type Shelf = {
  playlists: PlaylistRow[];
  categories: ShelfCategory[];
  artists: ArtistRow[];
  likedCount: number;
  totals: { playlists: number; categories: number; artists: number };
};

export const LIBRARY_TYPES = ["playlists", "categories", "artists"] as const;
export type LibraryType = (typeof LIBRARY_TYPES)[number];
export const LIBRARY_PAGE_SIZE = 48;

export type LibraryItem =
  | ({ kind: "playlist" } & PlaylistRow)
  | ({ kind: "category" } & ShelfCategory)
  | ({ kind: "artist" } & ArtistRow);

/** Explorer: a first look at each kind, the rest a page away. */
export type ExplorePage = {
  genres: GenreTile[];
  categories: ShelfCategory[];
  artists: ArtistRow[];
  totals: { genres: number; categories: number; artists: number };
};

export type HomePage = {
  recent: TrackCard[];
  /** "Recommandé par Ondify", null while the selection is empty. */
  picks: { id: string; name: string; trackCount: number; tracks: TrackCard[] } | null;
  /** Null until the IA category holds a published track. */
  ai: { id: string; trackCount: number; tracks: TrackCard[] } | null;
  categories: ShelfCategory[];
  genres: GenreTile[];
  artists: ArtistRow[];
  /** The other members' shared playlists, the latest first. */
  shared: PlaylistRow[];
};

/** What was published since the phone last asked: it then asks again from `until`. */
export type NewsPage = {
  until: string;
  /** The newest few, and how many in all. */
  tracks: { id: string; title: string; subtitle: string }[];
  trackCount: number;
  /** Up to 20, newest first. */
  categories: { id: string; name: string }[];
};

/** How far back the news reach: a phone that did not ask for a week only hears the last one. */
export const NEWS_REACH_MS = 7 * 24 * 60 * 60 * 1000;

/** The time the news start from, or null for a first ask, which only sets where the next one starts. */
export function newsSince(raw: string | undefined, now: Date): Date | null {
  if (!raw) return null;
  const since = new Date(raw);
  if (Number.isNaN(since.getTime()) || since > now) return null;
  return new Date(Math.max(since.getTime(), now.getTime() - NEWS_REACH_MS));
}

/** What a search found, the closest first. `best` is set only for a clear match, never for a
 *  remix or a beat. */
export type SearchPage = {
  best: { artist: ArtistRow } | { track: TrackCard } | null;
  tracks: TrackCard[];
  artists: ArtistRow[];
  categories: ShelfCategory[];
  genres: GenreTile[];
};

export type CategoryPage = { category: CategoryRow; tracks: TrackCard[] };

/** `cover` is the one chosen in the admin; without one, the page shows its tracks' mosaic. */
export type GenrePage = {
  genre: { id: string; name: string; trackCount: number; cover: ImageView | null };
  tracks: TrackCard[];
};

export type ArtistPage = {
  artist: { id: string; name: string; bio: string; links: string[]; photo: ImageView | null };
  tracks: TrackCard[];
};
