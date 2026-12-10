/** The scenes of the immersion, in the order the listener walks through them. */
export const SCENES = ["silk", "ridges", "ring", "aurora", "ink", "stars"] as const;
export type SceneName = (typeof SCENES)[number];

/** The moods each scene suits, as a range of energy: calm scenes for quiet songs, and so on. */
const SUITS: Record<SceneName, readonly [number, number]> = {
  aurora: [0, 0.45],
  ink: [0, 0.6],
  silk: [0.1, 0.8],
  ring: [0.25, 1],
  ridges: [0.3, 1],
  stars: [0.55, 1],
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

/** Scenes allowed: a flight through stars is too much movement for someone who asked for less. */
const allowed = (calm: boolean) => SCENES.filter((name) => !(calm && name === "stars"));

/** The scene for this seed and mood: one that suits the energy, never the one on screen. */
export function pickScene(seed: number, energy: number, avoid: SceneName | null, calm: boolean) {
  const open = allowed(calm).filter((name) => name !== avoid);
  const suited = open.filter((name) => energy >= SUITS[name][0] && energy <= SUITS[name][1]);
  const pool = suited.length > 0 ? suited : open;
  return pool[Math.floor(seed * pool.length)] ?? "silk";
}

/**
 * Decides when the scene changes: each new song gets its own once it has been heard for a few
 * seconds, a long song moves on now and then, and the listener can ask for another at any time
 * (which holds until the next song).
 */
export function createDirector(seed: number, calm: boolean) {
  // The immersion opens on a song already playing: its mood is not measured yet, so a middle one.
  let scene = pickScene(seed, 0.4, null, calm);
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
        return show(pickScene(seed, energy, scene, calm));
      }
      if (held < STAY) return null;
      turns += 1;
      return show(pickScene((seed + turns * 0.618) % 1, energy, scene, calm));
    },
    /** The listener asks for another scene: the next one in turn. */
    skip(): SceneName {
      const open = allowed(calm);
      waiting = null;
      show(open[(open.indexOf(scene) + 1) % open.length] ?? "silk");
      // No turn within this song: the next song's own scene resets the clock.
      held = Number.NEGATIVE_INFINITY;
      return scene;
    },
  };
}
