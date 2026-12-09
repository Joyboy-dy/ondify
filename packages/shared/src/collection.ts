import { z } from "zod";
import type { CoverRef, TrackCard } from "./listen";

/** A listener's own playlist, with its latest covers for its mosaic. */
export type PlaylistRow = { id: string; name: string; trackCount: number; covers: CoverRef[] };

/** One of the listener's playlists in "Enregistrer dans", and whether it holds the track. */
export type PlaylistChoice = { id: string; name: string; holds: boolean };

export type PlaylistPage = {
  playlist: { id: string; name: string; trackCount: number };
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
