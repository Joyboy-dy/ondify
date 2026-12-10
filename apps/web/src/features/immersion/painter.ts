import { ACESFilmicToneMapping, Camera, Scene, Vector2, WebGLRenderer } from "three";
import type { Feel } from "./analysis";
import type { SceneName } from "./choose";
import type { Palette } from "./palette";
import { shapesShot } from "./scenes/floating";
import { furShot } from "./scenes/fur";
import { cover, createKit, flatShot, type Kit, type Moment, type Shot } from "./scenes/kit";
import metal from "./scenes/metal.glsl?raw";
import { snowShot } from "./scenes/snow";
import waves from "./scenes/waves.glsl?raw";

const SHOTS: Record<SceneName, (kit: Kit) => Shot> = {
  waves: (kit) => flatShot(kit, waves),
  metal: (kit) => flatShot(kit, metal),
  fur: () => furShot(),
  shapes: (kit) => shapesShot(kit),
  snow: () => snowShot(),
};

/** Seconds of the dip through black from one scene to the next (and in from black at first). */
const FADE = 1.6;

const VEIL = `precision highp float;
uniform float u_alpha;
out vec4 colour;
void main() { colour = vec4(0.0, 0.0, 0.0, u_alpha); }`;

export type Look = { palette: Palette; seed: number };
export type Start = { calm: boolean; look: Look; scene: SceneName };

/** What the page tells the painter, wherever it runs. */
export type Message =
  | { type: "size"; width: number; height: number; ratio: number }
  | { type: "feel"; feel: Feel }
  | { type: "look"; look: Look }
  | { type: "scene"; scene: SceneName };

export type Painter = { receive: (message: Message) => void; stop: () => void };

// Workers in some browsers have no animation frames: a timer at about 60 a second instead.
const schedule =
  typeof requestAnimationFrame === "function"
    ? requestAnimationFrame
    : (draw: (now: number) => void) => self.setTimeout(() => draw(performance.now()), 16);
const unschedule =
  typeof cancelAnimationFrame === "function"
    ? cancelAnimationFrame
    : (id: number) => self.clearTimeout(id);

/**
 * Draws the scenes with Three.js on a canvas, in a worker or on the page: it only hears from
 * messages. A scene is built and compiled off to the side, then shown through a dip to black;
 * colours and seed glide to the new song's. Draws at a reduced resolution, lower still when frames
 * come late. `calm` (reduced motion) slows everything down. Returns null without WebGL2; `failed`
 * runs if a scene cannot be drawn on this device.
 */
export function createPainter(
  canvas: HTMLCanvasElement | OffscreenCanvas,
  start: Start,
  failed: () => void,
): Painter | null {
  let renderer: WebGLRenderer;
  try {
    renderer = new WebGLRenderer({ canvas, antialias: true, powerPreference: "high-performance" });
  } catch {
    return null;
  }
  renderer.toneMapping = ACESFilmicToneMapping;
  let frame = 0;
  let broken = false;
  renderer.debug.onShaderError = (gl, program, vertex, fragment) => {
    console.error(
      gl.getShaderInfoLog(fragment) || gl.getShaderInfoLog(vertex) || gl.getProgramInfoLog(program),
    );
    if (broken) return;
    broken = true;
    unschedule(frame);
    failed();
  };

  const kit = createKit(renderer);
  const built = new Map<SceneName, Shot>();
  const shotOf = (name: SceneName) => {
    const known = built.get(name);
    if (known) return known;
    const made = SHOTS[name](kit);
    built.set(name, made);
    return made;
  };
  const veil = { u_alpha: { value: 0 } };
  const veiled = new Scene().add(cover(VEIL, veil, true));
  const flat = new Camera();

  const { calm } = start;
  const colours = start.look.palette.flat();
  let target = colours.slice();
  let seedTarget = start.look.seed;
  const moment: Moment = {
    dt: 0,
    time: 0,
    flow: start.look.seed * 40,
    seed: start.look.seed,
    feel: { bass: 0, mid: 0, high: 0, beat: 0, energy: 0, bright: 0.5 },
    beats: 0,
    calm,
    colours,
    width: 1,
    height: 1,
    pixels: new Vector2(1, 1),
  };
  let size = { width: 0, height: 0, ratio: 1 };
  let drawn = { width: 0, height: 0, ratio: 0 };
  let shown: SceneName | null = null;
  let shot: Shot | null = null;
  let coming: { name: SceneName; shot: Shot } | null = null;
  let wanted: SceneName | null = null;
  let busy = false;
  let fade = 0;
  let scale = 0.75;
  let slow = 0;
  let last = performance.now();

  /** Compiles a scene off to the side (in parallel where the driver can): no stall when it comes. */
  const ask = (name: SceneName) => {
    if (busy) {
      wanted = name;
      return;
    }
    if (name === shown) return;
    busy = true;
    const next = shotOf(name);
    void renderer.compileAsync(next.scene, next.camera).then(() => {
      coming = { name, shot: next };
      fade = 0;
    });
  };

  const draw = (now: number) => {
    frame = schedule(draw);
    const elapsed = (now - last) / 1000;
    last = now;
    const dt = Math.min(0.1, elapsed);
    // Frames slower than 25 a second for a while: draw fewer pixels. Not 30: some screens and
    // power savers hold every page at 30, however light.
    slow = elapsed > 0.04 ? slow + 1 : Math.max(0, slow - 1);
    if (slow > 45 && scale > 0.4) {
      scale *= 0.85;
      slow = 0;
    }
    const ratio = Math.min(size.ratio, 1.5) * scale * (shot?.detail ?? 1);
    const width = Math.max(1, size.width);
    const height = Math.max(1, size.height);
    if (drawn.width !== width || drawn.height !== height || drawn.ratio !== ratio) {
      renderer.setPixelRatio(ratio);
      renderer.setSize(width, height, false);
      renderer.getDrawingBufferSize(moment.pixels);
      drawn = { width, height, ratio };
    }

    const { feel } = moment;
    moment.dt = dt;
    moment.width = width;
    moment.height = height;
    moment.flow += dt * (calm ? 0.08 : 0.25 + 1.1 * feel.energy + 0.6 * feel.beat);
    if (!calm) moment.time += dt;
    const ease = 1 - Math.exp(-dt / 0.8);
    for (let i = 0; i < colours.length; i++)
      colours[i] = (colours[i] ?? 0) + ((target[i] ?? 0) - (colours[i] ?? 0)) * ease;
    moment.seed += (seedTarget - moment.seed) * (1 - Math.exp(-dt / 1.2));

    let dip = 0;
    if (coming) {
      fade = Math.min(1, fade + dt / FADE);
      // Halfway, at the darkest, the new scene takes over.
      if (fade >= 0.5) {
        shot = coming.shot;
        shown = coming.name;
      }
      dip = 1 - Math.abs(fade * 2 - 1);
    }
    if (shot) {
      shot.update(moment);
      renderer.render(shot.scene, shot.camera);
    } else renderer.clear();
    if (dip > 0) {
      veil.u_alpha.value = dip * dip * (3 - 2 * dip);
      renderer.autoClear = false;
      renderer.render(veiled, flat);
      renderer.autoClear = true;
    }
    if (coming && fade >= 1) {
      coming = null;
      busy = false;
      const next = wanted;
      wanted = null;
      if (next) ask(next);
    }
  };
  ask(start.scene);
  frame = schedule(draw);

  return {
    receive: (message) => {
      if (message.type === "size") size = message;
      else if (message.type === "feel") {
        // The beat is exactly 1 on the frame it is heard, then fades.
        if (message.feel.beat === 1) moment.beats += 1;
        moment.feel = message.feel;
      } else if (message.type === "look") {
        target = message.look.palette.flat();
        seedTarget = message.look.seed;
      } else ask(message.scene);
    },
    stop: () => {
      unschedule(frame);
      renderer.dispose();
      renderer.forceContextLoss();
    },
  };
}
