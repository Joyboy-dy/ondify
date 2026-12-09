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
};

/** The line under a title: the artist, or what is known without one. */
export const trackSubtitle = (track: Pick<TrackCard, "artist" | "isAi">) =>
  track.artist?.name ?? (track.isAi ? "Généré par IA" : "Artiste inconnu");

/** A cover in a mosaic or a tile, drawn from `id` when there is no picture. */
export type CoverRef = { id: string; cover: ImageView | null };

/** A category with its latest covers: without a chosen picture, its tile shows them. */
export type ShelfCategory = CategoryRow & { covers: CoverRef[] };

/** A genre tile: the picture chosen in the admin, else the cover of its latest track. */
export type GenreTile = { id: string; name: string; trackCount: number; cover: CoverRef };

/** What the sidebar and the browse pages list: only what has something to play, and the
 *  listener's own playlists and liked tracks. */
export type Shelf = {
  categories: ShelfCategory[];
  artists: ArtistRow[];
  genres: GenreTile[];
  playlists: PlaylistRow[];
  likedCount: number;
};

export type HomePage = {
  recent: TrackCard[];
  /** Null until the IA category holds a published track. */
  ai: { id: string; trackCount: number; tracks: TrackCard[] } | null;
};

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
