import type { ArtistRow, CategoryRow, ImageView } from "./catalog";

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

/** A category with its latest covers: its tile shows them, as music apps do. */
export type ShelfCategory = CategoryRow & { covers: { id: string; cover: ImageView | null }[] };

/** What the sidebar lists: categories and artists that have something to play. */
export type Shelf = { categories: ShelfCategory[]; artists: ArtistRow[] };

export type HomePage = {
  recent: TrackCard[];
  /** Null until the IA category holds a published track. */
  ai: { id: string; trackCount: number; tracks: TrackCard[] } | null;
};

export type SearchResults = { tracks: TrackCard[]; artists: ArtistRow[] };

export type CategoryPage = { category: CategoryRow; tracks: TrackCard[] };

export type ArtistPage = {
  artist: { id: string; name: string; bio: string; links: string[]; photo: ImageView | null };
  tracks: TrackCard[];
};
