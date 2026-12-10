/** The scenes of the immersion, in the order the listener walks through them. */
export const SCENES = ["waves", "metal", "fur", "shapes", "snow"] as const;
export type SceneName = (typeof SCENES)[number];

/** The moods each scene suits, as a range of energy: calm scenes for quiet songs, and so on. */
const SUITS: Record<SceneName, readonly [number, number]> = {
  metal: [0, 0.6],
  fur: [0, 0.5],
  waves: [0.1, 0.85],
  snow: [0.2, 1],
  shapes: [0.45, 1],
};

/** Seconds of a new song heard before its scene is chosen: long enough for its mood to show. */
const LISTEN = 6;
/** Seconds on one scene before another comes, within a long song. */
const STAY = 150;

/** A seed from 0 to 1 for a track: the same track always gets the same look. */
export function seedOf(id: string) {
  let hash = 0;
  for (const char of id) hash = (hash * 31 + char.charCodeAt(0)) >>> 0;
  return (hash % 1000) / 1000;
}

/** The scene for this seed and mood: one that suits the energy, never the one on screen. */
export function pickScene(seed: number, energy: number, avoid: SceneName | null) {
  const open = SCENES.filter((name) => name !== avoid);
  const suited = open.filter((name) => energy >= SUITS[name][0] && energy <= SUITS[name][1]);
  const pool = suited.length > 0 ? suited : open;
  return pool[Math.floor(seed * pool.length)] ?? "waves";
}

/**
 * Decides when the scene changes: each new song gets its own once it has been heard for a few
 * seconds, a long song moves on now and then, and the listener can ask for another at any time
 * (which holds until the next song). `luck` picks the first scene (the song's seed by default).
 */
export function createDirector(seed: number, luck = seed) {
  // The immersion opens on a song already playing: its mood is not measured yet, so a middle one.
  let scene = pickScene(luck, 0.4, null);
  let waiting: number | null = null;
  let held = 0;
  let turns = 0;
  const show = (next: SceneName) => {
    scene = next;
    held = 0;
    return next;
  };
  return {
    get scene() {
      return scene;
    },
    /** A song starts (the same seed twice is the same song: nothing to do). */
    song(next: number) {
      if (next === seed) return;
      seed = next;
      turns = 0;
      waiting = LISTEN;
    },
    /** Moves time on; returns the scene to show when it changes. */
    step(dt: number, energy: number): SceneName | null {
      held += dt;
      if (waiting !== null) {
        waiting -= dt;
        if (waiting > 0) return null;
        waiting = null;
        return show(pickScene(seed, energy, scene));
      }
      if (held < STAY) return null;
      turns += 1;
      return show(pickScene((seed + turns * 0.618) % 1, energy, scene));
    },
    /** The listener asks for another scene: the next one in turn. */
    skip(): SceneName {
      waiting = null;
      show(SCENES[(SCENES.indexOf(scene) + 1) % SCENES.length] ?? "waves");
      // No turn within this song: the next song's own scene resets the clock.
      held = Number.NEGATIVE_INFINITY;
      return scene;
    },
  };
}
