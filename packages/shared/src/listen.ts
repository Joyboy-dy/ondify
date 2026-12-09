import type { ArtistRow, CategoryRow, ImageView } from "./catalog";

/** A published track as listeners see it, in lists and in the player. */
export type TrackCard = {
  id: string;
  title: string;
  artist: { id: string; name: string } | null;
  cover: ImageView | null;
  durationMs: number;
  isAi: boolean;
  /** Only for a track from another platform (Découvrir): it streams from there. */
  origin?: TrackOrigin;
};

export const PLATFORMS = ["jamendo", "audius"] as const;
export type Platform = (typeof PLATFORMS)[number];
export const platformNames: Record<Platform, string> = { jamendo: "Jamendo", audius: "Audius" };

export type TrackOrigin = {
  platform: Platform;
  /** The track's page on the platform: every credit links there. */
  page: string;
  audio: string;
  /** "CC BY-NC 3.0", when the platform gives the licence. */
  license: string | null;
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

/** Découvrir's genres, with the word each platform uses for them. */
export const DISCOVER_GENRES = [
  { id: "pop", label: "Pop", jamendo: "pop", audius: "Pop" },
  { id: "electro", label: "Électro", jamendo: "electronic", audius: "Electronic" },
  { id: "hip-hop", label: "Hip-hop", jamendo: "hiphop", audius: "Hip-Hop/Rap" },
  { id: "rock", label: "Rock", jamendo: "rock", audius: "Rock" },
  { id: "chill", label: "Chill", jamendo: "chillout", audius: "Lo-Fi" },
  { id: "jazz", label: "Jazz", jamendo: "jazz", audius: "Jazz" },
  { id: "ambient", label: "Ambient", jamendo: "ambient", audius: "Ambient" },
  { id: "classique", label: "Classique", jamendo: "classical", audius: "Classical" },
] as const;
export type DiscoverGenre = (typeof DISCOVER_GENRES)[number];

export const genreById = (id: string | undefined): DiscoverGenre | null =>
  DISCOVER_GENRES.find((genre) => genre.id === id) ?? null;

/** One platform's tracks; `failed` when it did not answer. */
export type DiscoverShelf = { platform: Platform; tracks: TrackCard[]; failed: boolean };

export type DiscoverPage = { shelves: DiscoverShelf[] };
