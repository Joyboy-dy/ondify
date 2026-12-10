const START = 0.75;
const LOWEST = 0.4;

/**
 * The share of the screen's pixels a scene draws. It drops when frames stay slower than 25 a
 * second for a while (not 30: some screens and power savers hold every page at 30, however
 * light). Each scene keeps its own level: a heavy one that had to drop finds it again when it
 * comes back, and does not blur the lighter ones.
 * shortcut: a level never climbs back while the mode stays open, reopen the mode to start afresh.
 */
export function createDetail<Scene>() {
  const kept = new Map<Scene, number>();
  let scene: Scene | null = null;
  let scale = START;
  let slow = 0;
  return {
    /** A scene takes over the screen. */
    show(next: Scene) {
      scene = next;
      scale = kept.get(next) ?? START;
      slow = 0;
    },
    /** Counts a frame that took `elapsed` seconds; the scale to draw the next one at. */
    frame(elapsed: number): number {
      slow = elapsed > 0.04 ? slow + 1 : Math.max(0, slow - 1);
      if (slow > 45 && scale > LOWEST) {
        scale *= 0.85;
        slow = 0;
        if (scene !== null) kept.set(scene, scale);
      }
      return scale;
    },
  };
}
