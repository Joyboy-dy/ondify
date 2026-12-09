import { z } from "zod";
import type { ImageView } from "./catalog";
import type { CoverRef, TrackCard } from "./listen";

/** Deep tones of the brand's world (teal, rust, sable, plum, moss, ink, wine, stone): drawn
 *  covers and tiles take one, and Lin text keeps 4.5:1 on every one. */
export const BRAND_TONES = [
  "#24434e",
  "#a04e33",
  "#7a5c3c",
  "#4b3b5c",
  "#3e5a48",
  "#2f4a6b",
  "#6b3a3a",
  "#5a5048",
] as const;

/** How a playlist looks: the picture its owner sent, else the tone they chose, else its
 *  tracks' covers (both null). */
export type PlaylistLook = { cover: ImageView | null; tone: string | null };

/** A listener's own playlist, with its latest covers for its mosaic. */
export type PlaylistRow = PlaylistLook & {
  id: string;
  name: string;
  trackCount: number;
  covers: CoverRef[];
};

/** One of the listener's playlists in "Enregistrer dans", and whether it holds the track. */
export type PlaylistChoice = { id: string; name: string; holds: boolean };

export type PlaylistPage = {
  playlist: PlaylistLook & { id: string; name: string; trackCount: number };
  tracks: TrackCard[];
};

/** Generous for one person, and a bound on what one account can store. */
export const MAX_PLAYLISTS = 200;
export const MAX_PLAYLIST_TRACKS = 1000;

const name = z.string().trim().min(1).max(60);
const trackId = z.string().min(1).max(40);

/** A new playlist, with the track it was created from, if any. */
export const newPlaylistSchema = z.strictObject({ name, trackId: trackId.optional() });
export const playlistNameSchema = z.strictObject({ name });
export const playlistTrackSchema = z.strictObject({ trackId });
/** A tone of the brand for the cover, or none to go back to the tracks' covers. */
export const playlistToneSchema = z.strictObject({ tone: z.enum(BRAND_TONES).nullable() });
