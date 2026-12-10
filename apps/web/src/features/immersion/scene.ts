import type { Feel } from "./analysis";
import type { Palette } from "./palette";

const VERTEX = "attribute vec2 a; void main() { gl_Position = vec4(a, 0.0, 1.0); }";

/**
 * Two ribbons of fine lines strung between two waves, over the cover's colours folding like ink
 * in water. The bass swells the waves, the mids ripple them, the highs light dust, a beat flares
 * the lines; the mood sets the pace. The seed bends each song's waves its own way.
 */
const FRAGMENT = `
#ifdef GL_FRAGMENT_PRECISION_HIGH
precision highp float;
#else
precision mediump float;
#endif
uniform vec2 u_res;
uniform float u_flow, u_time, u_bass, u_mid, u_high, u_beat, u_energy, u_bright, u_seed;
uniform vec3 u_c0, u_c1, u_c2;

float hash(vec2 p) {
  p = fract(p * vec2(123.34, 456.21));
  p += dot(p, p + 45.32);
  return fract(p.x * p.y);
}

float noise(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  vec2 u = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), u.x),
             mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), u.x), u.y);
}

float fbm(vec2 p) {
  float v = 0.0;
  float a = 0.5;
  for (int i = 0; i < 4; i++) {
    v += a * noise(p);
    p = p * 2.03 + vec2(17.1, 9.2);
    a *= 0.5;
  }
  return v;
}

const int LINES = 18;

void main() {
  // Measured on the shorter side: a phone held upright sees the whole wave, not a slice of it.
  float side = min(u_res.x, u_res.y);
  vec2 p = (gl_FragCoord.xy - 0.5 * u_res) / side;
  vec2 uv = gl_FragCoord.xy / u_res;
  float px = 1.0 / side;

  vec2 q = p * 1.1;
  vec2 w = vec2(fbm(q + vec2(0.0, u_flow * 0.04)), fbm(q + vec2(5.2, 1.3) - u_flow * 0.03));
  float m = fbm(q + 1.7 * w + u_seed * 4.0);
  vec3 col = mix(u_c0, u_c1, smoothstep(0.35, 0.75, m));
  col = mix(col, u_c2, smoothstep(0.6, 0.9, w.y) * 0.35);
  col *= (0.018 + 0.022 * u_energy + 0.035 * u_beat + 0.015 * u_bass) * (0.4 + m);

  float env = 0.35 + 0.65 * exp(-p.x * p.x * 1.1);
  float width = max(px * 1.1, 0.0012) * (1.0 + 0.6 * u_beat);
  for (int r = 0; r < 2; r++) {
    float fr = float(r);
    float k = mix(1.6, 2.8, fract(u_seed * 1.7 + fr * 0.37));
    float phase = u_seed * 6.2832 + fr * 2.1;
    float centre = mix(0.08, -0.05, fr);
    float amp = (0.06 + 0.08 * u_energy + 0.12 * u_bass) * mix(1.3, 1.0, fr) * env;
    float a = centre + amp * sin(k * p.x + u_flow * 0.8 + phase);
    float b = centre + amp * sin(k * 1.17 * p.x - u_flow * 0.55 + phase + 2.4 * sin(0.7 * p.x + u_flow * 0.3));
    float wig = (0.01 + 0.035 * u_mid) * env * sin(k * 3.3 * p.x - u_flow * 1.6 + phase);
    // Packed lines (where the ribbon turns edge-on) share their light instead of burning white.
    float share = clamp(abs(b - a) / (float(LINES) * width * 3.0), 0.12, 1.0);
    float light = mix(0.4, 1.0, fr) * (0.7 + 0.5 * u_energy) * env;
    if (abs(p.y - centre) > abs(amp) * 2.2 + 0.25) continue;
    for (int i = 0; i < LINES; i++) {
      float t = float(i) / float(LINES - 1);
      float d = abs(p.y - mix(a, b, t) - wig * (t - 0.5) * 2.0);
      float line = exp(-(d * d) / (width * width)) * 0.6 * share * (0.45 + 0.55 * abs(2.0 * t - 1.0));
      float halo = exp(-d / (px * 10.0 + 0.004)) * (0.03 + 0.1 * u_beat);
      vec3 tint = mix(
        mix(u_c1, u_c2, clamp(t + (u_bright - 0.5) * 0.6, 0.0, 1.0)),
        u_c0,
        0.5 + 0.5 * sin(p.x * 0.9 + u_flow * 0.25 + fr * 1.7)
      );
      col += tint * (line + halo) * light;
    }
  }

  col += u_c1 * u_beat * 0.05 * exp(-abs(p.y) * 6.0) * env;

  vec2 sp = p * 9.0 + vec2(u_flow * 0.35, u_flow * 0.12);
  vec2 cell = floor(sp);
  float h = hash(cell);
  vec2 off = vec2(hash(cell + 3.1), hash(cell + 7.7)) - 0.5;
  float star = smoothstep(0.05, 0.0, length(fract(sp) - 0.5 - off * 0.6)) * step(0.86, h);
  float twinkle = 0.5 + 0.5 * sin(u_time * (1.2 + 2.5 * h) + h * 40.0);
  col += mix(u_c2, vec3(1.0), 0.5) * star * twinkle * (0.06 + 0.8 * u_high) * 0.5;

  vec2 v = (uv - 0.5) * vec2(0.8, 1.0);
  col *= 1.0 - 1.2 * dot(v, v);
  // The sides sink into the dark, like a stage: the waves come from and go into the night.
  col *= 1.0 - 0.6 * smoothstep(0.55, 1.0, abs(uv.x * 2.0 - 1.0));
  col = pow(1.0 - exp(-col * 1.4), vec3(0.4545));
  col += (hash(gl_FragCoord.xy + fract(u_time * 7.0) * 91.0) - 0.5) * 0.015;
  gl_FragColor = vec4(col, 1.0);
}
`;

const UNIFORMS = [
  "u_res",
  "u_flow",
  "u_time",
  "u_bass",
  "u_mid",
  "u_high",
  "u_beat",
  "u_energy",
  "u_bright",
  "u_seed",
  "u_c0",
  "u_c1",
  "u_c2",
] as const;
type Uniform = (typeof UNIFORMS)[number];

function compile(gl: WebGLRenderingContext, type: number, source: string) {
  const shader = gl.createShader(type);
  if (!shader) return null;
  gl.shaderSource(shader, source);
  gl.compileShader(shader);
  return gl.getShaderParameter(shader, gl.COMPILE_STATUS) ? shader : null;
}

/** Builds the program and the one triangle that covers the screen. */
function prepare(gl: WebGLRenderingContext) {
  const vertex = compile(gl, gl.VERTEX_SHADER, VERTEX);
  const fragment = compile(gl, gl.FRAGMENT_SHADER, FRAGMENT);
  const program = gl.createProgram();
  if (!vertex || !fragment || !program) return null;
  gl.attachShader(program, vertex);
  gl.attachShader(program, fragment);
  gl.bindAttribLocation(program, 0, "a");
  gl.linkProgram(program);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) return null;
  gl.useProgram(program);
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
  gl.enableVertexAttribArray(0);
  gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
  return Object.fromEntries(
    UNIFORMS.map((name) => [name, gl.getUniformLocation(program, name)]),
  ) as Record<Uniform, WebGLUniformLocation | null>;
}

type Look = { palette: Palette; seed: number };

export type Scene = { look: (look: Look) => void; stop: () => void };

/** A seed from 0 to 1 for a track: the same track always bends the same way. */
export function seedOf(id: string) {
  let hash = 0;
  for (const char of id) hash = (hash * 31 + char.charCodeAt(0)) >>> 0;
  return (hash % 1000) / 1000;
}

/**
 * Draws the scene on the canvas until stopped. `calm` (reduced motion) keeps a slow drift with
 * no flare or swell. Draws at a reduced resolution, and lower still when frames come late.
 */
export function startScene(
  canvas: HTMLCanvasElement,
  { calm, feel, look }: { calm: boolean; feel: (dt: number) => Feel; look: Look },
): Scene | null {
  const gl = canvas.getContext("webgl", { alpha: false, antialias: false, depth: false });
  if (!gl) return null;
  let uniforms = prepare(gl);
  if (!uniforms) return null;

  const colours = look.palette.flat();
  let target = colours.slice();
  let seed = look.seed;
  let seedTarget = look.seed;
  let flow = seed * 40;
  let time = 0;
  let scale = 0.75;
  let slow = 0;
  let last = performance.now();
  let frame = 0;

  const draw = (now: number) => {
    frame = requestAnimationFrame(draw);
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
    const ratio = Math.min(window.devicePixelRatio || 1, 1.5) * scale;
    const width = Math.round(canvas.clientWidth * ratio);
    const height = Math.round(canvas.clientHeight * ratio);
    if (canvas.width !== width || canvas.height !== height) {
      canvas.width = width;
      canvas.height = height;
      gl.viewport(0, 0, width, height);
    }

    const heard = feel(dt);
    const beat = calm ? 0 : heard.beat;
    flow += dt * (calm ? 0.08 : 0.25 + 1.1 * heard.energy + 0.6 * beat);
    if (!calm) time += dt;
    const ease = 1 - Math.exp(-dt / 0.8);
    for (let i = 0; i < colours.length; i++)
      colours[i] = (colours[i] ?? 0) + ((target[i] ?? 0) - (colours[i] ?? 0)) * ease;
    seed += (seedTarget - seed) * (1 - Math.exp(-dt / 1.2));

    if (!uniforms) return;
    gl.uniform2f(uniforms.u_res, width, height);
    gl.uniform1f(uniforms.u_flow, flow);
    gl.uniform1f(uniforms.u_time, time);
    gl.uniform1f(uniforms.u_bass, calm ? heard.bass * 0.3 : heard.bass);
    gl.uniform1f(uniforms.u_mid, heard.mid);
    gl.uniform1f(uniforms.u_high, heard.high);
    gl.uniform1f(uniforms.u_beat, beat);
    gl.uniform1f(uniforms.u_energy, heard.energy);
    gl.uniform1f(uniforms.u_bright, heard.bright);
    gl.uniform1f(uniforms.u_seed, seed);
    gl.uniform3fv(uniforms.u_c0, colours.slice(0, 3));
    gl.uniform3fv(uniforms.u_c1, colours.slice(3, 6));
    gl.uniform3fv(uniforms.u_c2, colours.slice(6, 9));
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  };

  const lost = (event: Event) => {
    event.preventDefault();
    cancelAnimationFrame(frame);
  };
  const restored = () => {
    uniforms = prepare(gl);
    last = performance.now();
    frame = requestAnimationFrame(draw);
  };
  canvas.addEventListener("webglcontextlost", lost);
  canvas.addEventListener("webglcontextrestored", restored);
  frame = requestAnimationFrame(draw);

  return {
    look: (next) => {
      target = next.palette.flat();
      seedTarget = next.seed;
    },
    stop: () => {
      cancelAnimationFrame(frame);
      canvas.removeEventListener("webglcontextlost", lost);
      canvas.removeEventListener("webglcontextrestored", restored);
      // Free the graphics memory once the canvas is gone; a canvas kept (React's double run in
      // development) must keep its context.
      if (!canvas.isConnected) gl.getExtension("WEBGL_lose_context")?.loseContext();
    },
  };
}
