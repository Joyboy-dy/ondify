import { useSyncExternalStore } from "react";
import { trackSubtitle, type TrackCard } from "@ondify/shared";
import {
  nextIndex,
  nextRepeat,
  previousIndex,
  reorderUpcoming,
  setShuffle,
  startQueue,
  type Queue,
  type QueueSource,
} from "./queue";

export type PlayerState = {
  queue: Queue | null;
  playing: boolean;
  /** Waiting for the audio to arrive. */
  loading: boolean;
  /** In seconds, like the audio element. */
  position: number;
  duration: number;
  volume: number;
  error: string | null;
  /** The full-screen player is open. */
  expanded: boolean;
  /** "À suivre" shows in the full-screen player. */
  queueOpen: boolean;
};

const initial: PlayerState = {
  queue: null,
  playing: false,
  loading: false,
  position: 0,
  duration: 0,
  volume: 1,
  error: null,
  expanded: false,
  queueOpen: false,
};

let state = initial;
const listeners = new Set<() => void>();

function set(patch: Partial<PlayerState>) {
  state = { ...state, ...patch };
  for (const listener of listeners) listener();
}

const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => listeners.delete(listener);
};

/** Reads part of the player. The selector returns a value or a reference already in the state. */
export function usePlayer<T>(select: (state: PlayerState) => T): T {
  return useSyncExternalStore(
    subscribe,
    () => select(state),
    () => select(initial),
  );
}

export const currentTrack = (s: PlayerState): TrackCard | null =>
  s.queue?.tracks[s.queue.index] ?? null;

// One audio element for the whole app: playback goes on from page to page.
let audio: HTMLAudioElement | null = null;
let storageKey: string | null = null;
let savedAt = 0;

type Saved = { queue: Queue; position: number; volume: number };

function save() {
  if (!storageKey || !state.queue) return;
  const saved: Saved = { queue: state.queue, position: state.position, volume: state.volume };
  try {
    localStorage.setItem(storageKey, JSON.stringify(saved));
  } catch {
    // Private browsing or a full storage: playback works, only the resume is lost.
  }
}

function readSaved(key: string): Saved | null {
  try {
    const saved = JSON.parse(localStorage.getItem(key) ?? "null") as Saved | null;
    const ok = saved && Array.isArray(saved.queue?.tracks) && saved.queue.tracks[saved.queue.index];
    return ok ? saved : null;
  } catch {
    return null;
  }
}

const mediaSession = () =>
  typeof navigator !== "undefined" && "mediaSession" in navigator ? navigator.mediaSession : null;

function syncPositionState() {
  const session = mediaSession();
  if (!session || !audio || !Number.isFinite(audio.duration)) return;
  session.setPositionState({
    duration: audio.duration,
    position: Math.min(audio.currentTime, audio.duration),
    playbackRate: audio.playbackRate,
  });
}

function showInMediaSession(track: TrackCard) {
  const session = mediaSession();
  if (!session) return;
  session.metadata = new MediaMetadata({
    title: track.title,
    artist: trackSubtitle(track),
    artwork: track.cover ? [{ src: new URL(track.cover.url, location.origin).href }] : [],
  });
}

const onPlayRefused = (error: unknown) => {
  // A new track replacing the one starting is not a failure.
  if (error instanceof DOMException && error.name === "AbortError") return;
  set({ playing: false, loading: false });
};

function createAudio(): HTMLAudioElement {
  const element = new Audio();
  element.preload = "auto";
  element.addEventListener("timeupdate", () => {
    set({ position: element.currentTime });
    if (Date.now() - savedAt > 5000) {
      savedAt = Date.now();
      save();
    }
  });
  element.addEventListener("durationchange", () => {
    if (Number.isFinite(element.duration)) set({ duration: element.duration });
    syncPositionState();
  });
  element.addEventListener("play", () => {
    set({ playing: true, error: null });
    const session = mediaSession();
    if (session) session.playbackState = "playing";
  });
  element.addEventListener("pause", () => {
    set({ playing: false });
    const session = mediaSession();
    if (session) session.playbackState = "paused";
    save();
  });
  element.addEventListener("waiting", () => set({ loading: true }));
  element.addEventListener("playing", () => set({ loading: false }));
  element.addEventListener("seeked", syncPositionState);
  element.addEventListener("ended", () => advance(true));
  element.addEventListener("error", () =>
    set({
      playing: false,
      loading: false,
      error: "Ce morceau ne peut pas être lu pour l'instant.",
    }),
  );

  const session = mediaSession();
  if (session) {
    const handlers: [MediaSessionAction, MediaSessionActionHandler][] = [
      ["play", () => audio?.paused && togglePlay()],
      ["pause", () => audio?.pause()],
      ["previoustrack", () => previous()],
      ["nexttrack", () => next()],
      ["seekbackward", (details) => seekBy(-(details.seekOffset ?? 10))],
      ["seekforward", (details) => seekBy(details.seekOffset ?? 10)],
      ["seekto", (details) => details.seekTime !== undefined && seek(details.seekTime)],
    ];
    for (const [action, handler] of handlers) {
      try {
        session.setActionHandler(action, handler);
      } catch {
        // This browser does not offer that action.
      }
    }
  }
  return element;
}

function load(queue: Queue, play: boolean, startAt = 0) {
  const track = queue.tracks[queue.index];
  if (!track || !audio) return;
  const src = `/api/tracks/${track.id}/audio`;
  // A failed load keeps its src: setting it again is what retries.
  if (audio.getAttribute("src") !== src || audio.error) audio.src = src;
  audio.currentTime = startAt;
  set({ queue, position: startAt, duration: track.durationMs / 1000, error: null, loading: play });
  showInMediaSession(track);
  save();
  if (play) void audio.play().catch(onPlayRefused);
}

function advance(ended: boolean) {
  const queue = state.queue;
  if (!queue) return;
  const index = nextIndex(queue, ended);
  // The end of the list: stay on the last track, back at its start.
  if (index === null) load(queue, false);
  else load({ ...queue, index }, true);
}

/** Wires the audio and brings back this person's last listening, paused where they left it. */
export function initPlayer(userId: string): () => void {
  audio ??= createAudio();
  const key = `ondify:player:${userId}`;
  // Another account in the same tab: nothing of the previous one carries over.
  if (storageKey && storageKey !== key) stopPlayer();
  storageKey = key;
  const saved = state.queue ? null : readSaved(storageKey);
  if (saved) {
    audio.volume = saved.volume;
    const track = saved.queue.tracks[saved.queue.index];
    set({
      queue: saved.queue,
      position: saved.position,
      duration: (track?.durationMs ?? 0) / 1000,
      volume: saved.volume,
    });
  }
  window.addEventListener("pagehide", save);
  return () => window.removeEventListener("pagehide", save);
}

/** On sign-out: silence, and nothing of this person left on screen or in the audio. */
export function stopPlayer() {
  save();
  if (audio) {
    audio.pause();
    audio.removeAttribute("src");
    audio.load(); // without it the element keeps downloading the old file
    // The next account starts at the level the screen shows, not at this person's.
    audio.volume = initial.volume;
  }
  volumeBeforeMute = initial.volume;
  storageKey = null;
  set(initial);
}

export function playTracks(
  tracks: TrackCard[],
  index: number,
  source: QueueSource,
  startAt?: number,
) {
  const settings = state.queue ?? { shuffle: false, repeat: "off" as const };
  const queue = startQueue(tracks, index, source, settings);
  // The track already in the player: its row pauses or resumes it, like its play button.
  if (startAt === undefined && currentTrack(state)?.id === tracks[index]?.id) {
    set({ queue });
    save();
    togglePlay();
    return;
  }
  load(queue, true, startAt);
}

/** Plays a whole list in a random order, from a random track, with shuffle left on. */
export function shuffleTracks(tracks: TrackCard[], source: QueueSource) {
  const index = Math.floor(Math.random() * tracks.length);
  const repeat = state.queue?.repeat ?? "off";
  load(startQueue(tracks, index, source, { shuffle: true, repeat }), true, 0);
}

/** Plays a track from `seconds`, staying in it when it is already the one loaded. */
export function playTrackAt(track: TrackCard, source: QueueSource, seconds: number) {
  if (currentTrack(state)?.id !== track.id || !audio?.getAttribute("src") || audio.error) {
    playTracks([track], 0, source, Math.max(0, seconds));
    return;
  }
  seek(seconds);
  if (audio.paused) void audio.play().catch(onPlayRefused);
}

/** The position to the millisecond: `position` only moves a few times a second. */
/** The element playing, for what only listens to it (the immersion). */
export const playingElement = () => audio;

export const currentTime = (): number =>
  audio?.getAttribute("src") ? audio.currentTime : state.position;

export function togglePlay() {
  if (!audio || !state.queue) return;
  // After a reload the audio is not loaded yet: start where the last listening stopped.
  if (!audio.getAttribute("src") || audio.error) load(state.queue, true, state.position);
  else if (audio.paused) void audio.play().catch(onPlayRefused);
  else audio.pause();
}

export const next = () => advance(false);

export function previous() {
  const queue = state.queue;
  if (!queue) return;
  // A few seconds in, Previous goes back to the start of the track, as in most players.
  if (state.position > 3) seek(0);
  else load({ ...queue, index: previousIndex(queue) }, true);
}

export function jumpTo(index: number) {
  if (state.queue) load({ ...state.queue, index }, true);
}

export function seek(seconds: number) {
  if (!audio || !state.queue) return;
  const position = Math.min(Math.max(0, seconds), state.duration || seconds);
  if (!audio.getAttribute("src")) {
    set({ position });
    return;
  }
  audio.currentTime = position;
  set({ position });
}

export const seekBy = (delta: number) => seek(state.position + delta);

/** Shows a sentence under the title until the next track plays (a download that failed). */
export const showPlayerMessage = (message: string) => set({ error: message });

export function setVolume(volume: number) {
  if (audio) audio.volume = volume;
  set({ volume });
}

/** ↑ and ↓: the level by steps, kept between silence and full, without float crumbs. */
export const changeVolume = (delta: number) =>
  setVolume(Math.min(1, Math.max(0, Math.round((state.volume + delta) * 100) / 100)));

// The level to come back to after a mute.
let volumeBeforeMute = 1;

/** A click on the speaker: silence, then the level it had before. */
export function toggleMute() {
  if (state.volume > 0) {
    volumeBeforeMute = state.volume;
    setVolume(0);
  } else setVolume(volumeBeforeMute);
}

/** Closes the bar: playback stops and the listening is not offered again after a reload. */
export function closePlayer() {
  audio?.pause();
  audio?.removeAttribute("src");
  audio?.load(); // without it the element keeps downloading the old file
  if (storageKey) localStorage.removeItem(storageKey);
  set({ ...initial, volume: state.volume });
}

function changeQueue(change: (queue: Queue) => Queue) {
  if (!state.queue) return;
  set({ queue: change(state.queue) });
  save();
}

export const toggleShuffle = () => changeQueue((queue) => setShuffle(queue, !queue.shuffle));
export const cycleRepeat = () =>
  changeQueue((queue) => ({ ...queue, repeat: nextRepeat(queue.repeat) }));
export const reorder = (ids: string[]) => changeQueue((queue) => reorderUpcoming(queue, ids));

export const setExpanded = (expanded: boolean) => set({ expanded });
/** Q: opens "À suivre" in the full-screen player, or hides it. */
export const toggleQueue = () =>
  set(
    state.expanded && state.queueOpen ? { queueOpen: false } : { expanded: true, queueOpen: true },
  );
/** L: the lyrics live in the full-screen player. */
export const toggleLyrics = () => set({ expanded: !state.expanded });
