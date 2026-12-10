import { BANDS, type Feel } from "./analysis";
import type { SceneName } from "./choose";
import type { Palette } from "./palette";
import common from "./scenes/common.glsl?raw";
import aurora from "./scenes/aurora.glsl?raw";
import ink from "./scenes/ink.glsl?raw";
import ridges from "./scenes/ridges.glsl?raw";
import ring from "./scenes/ring.glsl?raw";
import silk from "./scenes/silk.glsl?raw";
import stars from "./scenes/stars.glsl?raw";

const SOURCES: Record<SceneName, string> = { silk, ridges, ring, aurora, ink, stars };

const VERTEX = "#version 300 es\nin vec2 a;\nvoid main() { gl_Position = vec4(a, 0.0, 1.0); }";

/** The spectrum's memory: one row every twentieth of a second, 64 rows, about three seconds. */
const ROWS = 64;
const ROW_TIME = 1 / 20;
/** Seconds for one scene to melt into the next. */
const FADE = 1.6;

const UNIFORMS = [
  "u_res",
  "u_time",
  "u_flow",
  "u_seed",
  "u_bass",
  "u_mid",
  "u_high",
  "u_beat",
  "u_energy",
  "u_bright",
  "u_c0",
  "u_c1",
  "u_c2",
  "u_head",
  "u_phase",
  "u_drift",
] as const;
type Uniforms = Record<(typeof UNIFORMS)[number], WebGLUniformLocation | null>;

export type Look = { palette: Palette; seed: number };
export type Start = { calm: boolean; look: Look; scene: SceneName };

/** What the page tells the painter, wherever it runs. */
export type Message =
  | { type: "size"; width: number; height: number; ratio: number }
  | { type: "feel"; feel: Feel; bands: Uint8Array }
  | { type: "look"; look: Look }
  | { type: "scene"; scene: SceneName };

export type Painter = { receive: (message: Message) => void; stop: () => void };

function shader(gl: WebGL2RenderingContext, type: number, source: string) {
  const made = gl.createShader(type);
  if (!made) return null;
  gl.shaderSource(made, source);
  gl.compileShader(made);
  return made;
}

/** Asks for a scene's program without waiting: the driver may build them all side by side. */
function build(gl: WebGL2RenderingContext, vertex: WebGLShader, source: string) {
  const fragment = shader(gl, gl.FRAGMENT_SHADER, `${common}\n${source}`);
  if (!fragment) return null;
  const program = gl.createProgram();
  gl.attachShader(program, vertex);
  gl.attachShader(program, fragment);
  gl.bindAttribLocation(program, 0, "a");
  gl.linkProgram(program);
  return { program, fragment };
}

/** A built program, once linked, with its uniforms; null if it failed. Waits until it is built. */
function finish(gl: WebGL2RenderingContext, built: ReturnType<typeof build>) {
  if (!built) return null;
  const { program, fragment } = built;
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
    console.error(gl.getShaderInfoLog(fragment) || gl.getProgramInfoLog(program));
    return null;
  }
  gl.useProgram(program);
  gl.uniform1i(gl.getUniformLocation(program, "u_spectrum"), 0);
  gl.uniform1i(gl.getUniformLocation(program, "u_noise"), 1);
  const uniforms = Object.fromEntries(
    UNIFORMS.map((name) => [name, gl.getUniformLocation(program, name)]),
  ) as Uniforms;
  return { program, uniforms };
}

/** Random values that are the same at every visit, so a song keeps its look. */
function grain() {
  const values = new Uint8Array(256 * 256);
  let state = 0x9e3779b9;
  for (let i = 0; i < values.length; i++) {
    state = (state + 0x6d2b79f5) | 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t ^= t + Math.imul(t ^ (t >>> 7), 61 | t);
    values[i] = (t ^ (t >>> 14)) >>> 24;
  }
  return values;
}

function texture(gl: WebGL2RenderingContext, unit: number, size: number, data: Uint8Array) {
  gl.activeTexture(gl.TEXTURE0 + unit);
  gl.bindTexture(gl.TEXTURE_2D, gl.createTexture());
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.R8, size, size, 0, gl.RED, gl.UNSIGNED_BYTE, data);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, unit === 0 ? gl.CLAMP_TO_EDGE : gl.REPEAT);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.REPEAT);
}

/** Every scene's program (still building), the triangle that covers the screen, the textures. */
function prepare(gl: WebGL2RenderingContext) {
  const vertex = shader(gl, gl.VERTEX_SHADER, VERTEX);
  if (!vertex) return null;
  const built = {} as Record<SceneName, ReturnType<typeof build>>;
  for (const [name, source] of Object.entries(SOURCES) as [SceneName, string][])
    built[name] = build(gl, vertex, source);
  gl.bindVertexArray(gl.createVertexArray());
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
  gl.enableVertexAttribArray(0);
  gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
  gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);
  texture(gl, 1, 256, grain());
  texture(gl, 0, ROWS, new Uint8Array(ROWS * ROWS));
  return built;
}

type Program = NonNullable<ReturnType<typeof finish>>;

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
 * Draws the scenes on a canvas, in a worker or on the page: it only hears from messages. Scenes
 * melt into each other; colours and seed glide to the new song's. Draws at a reduced resolution,
 * and lower still when frames come late. `calm` (reduced motion) keeps a slow drift, no flares.
 */
export function createPainter(
  canvas: HTMLCanvasElement | OffscreenCanvas,
  start: Start,
): Painter | null {
  const options = { alpha: false, antialias: false, depth: false };
  const gl = canvas.getContext("webgl2", options) as WebGL2RenderingContext | null;
  if (!gl) return null;
  // Where the driver can build programs off to the side, wait only for the scene on screen.
  const parallel = gl.getExtension("KHR_parallel_shader_compile");
  let built = prepare(gl);
  const ready = new Map<SceneName, Program | null>();
  /** A scene's program; undefined while still building, null if this device cannot draw it. */
  const program = (name: SceneName) => {
    if (ready.has(name)) return ready.get(name);
    const one = built?.[name] ?? null;
    if (one && parallel && !gl.getProgramParameter(one.program, parallel.COMPLETION_STATUS_KHR))
      return undefined;
    const entry = finish(gl, one);
    ready.set(name, entry);
    return entry;
  };
  ready.set(start.scene, finish(gl, built?.[start.scene] ?? null));
  if (!ready.get(start.scene)) return null;

  const { calm } = start;
  let feel: Feel = { bass: 0, mid: 0, high: 0, beat: 0, energy: 0, bright: 0.5 };
  const bands = new Uint8Array(BANDS);
  const colours = start.look.palette.flat();
  let target = colours.slice();
  let seed = start.look.seed;
  let seedTarget = seed;
  let size = { width: 0, height: 0, ratio: 1 };
  let scene = start.scene;
  let next: SceneName | null = null;
  let queued: SceneName | null = null;
  let fade = 0;
  let flow = seed * 40;
  let time = 0;
  let rows = 0;
  let rowClock = 0;
  let scale = 0.75;
  let slow = 0;
  let last = performance.now();
  let frame = 0;

  const paint = (entry: Program, alpha: number, width: number, height: number) => {
    const u = entry.uniforms;
    gl.useProgram(entry.program);
    gl.uniform2f(u.u_res, width, height);
    gl.uniform1f(u.u_time, time);
    gl.uniform1f(u.u_flow, flow);
    gl.uniform1f(u.u_seed, seed);
    gl.uniform1f(u.u_bass, calm ? feel.bass * 0.3 : feel.bass);
    gl.uniform1f(u.u_mid, feel.mid);
    gl.uniform1f(u.u_high, feel.high);
    gl.uniform1f(u.u_beat, calm ? 0 : feel.beat);
    gl.uniform1f(u.u_energy, feel.energy);
    gl.uniform1f(u.u_bright, feel.bright);
    gl.uniform3fv(u.u_c0, colours, 0, 3);
    gl.uniform3fv(u.u_c1, colours, 3, 3);
    gl.uniform3fv(u.u_c2, colours, 6, 3);
    gl.uniform1f(u.u_head, rows % ROWS);
    gl.uniform1f(u.u_phase, rowClock / ROW_TIME);
    // Wrapped at a multiple of every scene's spacing (2, 6), so nothing jumps when it wraps.
    gl.uniform1f(u.u_drift, (rows % 3600) + rowClock / ROW_TIME);
    if (alpha < 1) {
      gl.enable(gl.BLEND);
      gl.blendColor(0, 0, 0, alpha);
      gl.blendFunc(gl.CONSTANT_ALPHA, gl.ONE_MINUS_CONSTANT_ALPHA);
    } else gl.disable(gl.BLEND);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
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
    const ratio = Math.min(size.ratio, 1.5) * scale;
    const width = Math.max(1, Math.round(size.width * ratio));
    const height = Math.max(1, Math.round(size.height * ratio));
    if (canvas.width !== width || canvas.height !== height) {
      canvas.width = width;
      canvas.height = height;
      gl.viewport(0, 0, width, height);
    }

    flow += dt * (calm ? 0.08 : 0.25 + 1.1 * feel.energy + 0.6 * feel.beat);
    if (!calm) time += dt;
    const ease = 1 - Math.exp(-dt / 0.8);
    for (let i = 0; i < colours.length; i++)
      colours[i] = (colours[i] ?? 0) + ((target[i] ?? 0) - (colours[i] ?? 0)) * ease;
    seed += (seedTarget - seed) * (1 - Math.exp(-dt / 1.2));
    rowClock += dt;
    while (rowClock >= ROW_TIME) {
      rowClock -= ROW_TIME;
      rows += 1;
      gl.activeTexture(gl.TEXTURE0);
      gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, rows % ROWS, BANDS, 1, gl.RED, gl.UNSIGNED_BYTE, bands);
    }

    const current = program(scene);
    if (!current) return;
    paint(current, 1, width, height);
    if (!next) return;
    const coming = program(next);
    if (coming === undefined) return;
    if (coming) {
      fade = Math.min(1, fade + dt / FADE);
      paint(coming, fade * fade * (3 - 2 * fade), width, height);
      if (fade < 1) return;
      scene = next;
    }
    next = queued !== scene ? queued : null;
    queued = null;
    fade = 0;
  };

  const lost = (event: Event) => {
    event.preventDefault();
    unschedule(frame);
  };
  const restored = () => {
    built = prepare(gl);
    ready.clear();
    last = performance.now();
    frame = schedule(draw);
  };
  canvas.addEventListener("webglcontextlost", lost);
  canvas.addEventListener("webglcontextrestored", restored);
  frame = schedule(draw);

  return {
    receive: (message) => {
      if (message.type === "size") size = message;
      else if (message.type === "feel") {
        feel = message.feel;
        bands.set(message.bands);
      } else if (message.type === "look") {
        target = message.look.palette.flat();
        seedTarget = message.look.seed;
      } else if (next) queued = message.scene;
      else if (message.scene !== scene) {
        next = message.scene;
        fade = 0;
      }
    },
    stop: () => {
      unschedule(frame);
      canvas.removeEventListener("webglcontextlost", lost);
      canvas.removeEventListener("webglcontextrestored", restored);
      gl.getExtension("WEBGL_lose_context")?.loseContext();
    },
  };
}
