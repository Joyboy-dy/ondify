import {
  Camera,
  DataTexture,
  GLSL3,
  LinearFilter,
  Mesh,
  PMREMGenerator,
  PlaneGeometry,
  RawShaderMaterial,
  RedFormat,
  RepeatWrapping,
  Scene,
  UnsignedByteType,
  Vector2,
  Vector3,
  type IUniform,
  type Texture,
  type WebGLRenderer,
} from "three";
import { RoomEnvironment } from "three/addons/environments/RoomEnvironment.js";
import type { Feel } from "../analysis";
import common from "./common.glsl?raw";

/** What a scene is told at every frame. */
export type Moment = {
  dt: number;
  /** Seconds of motion so far: stands still with fewer animations. */
  time: number;
  /** Distance travelled: goes faster with the music. */
  flow: number;
  seed: number;
  feel: Feel;
  /** Beats heard so far: a scene answers when it grows. */
  beats: number;
  calm: boolean;
  /** The cover's three colours, linear RGB, one after the other. */
  colours: number[];
  /** The canvas in page pixels, and in drawn pixels. */
  width: number;
  height: number;
  pixels: Vector2;
};

/** One scene, ready to be drawn. */
export type Shot = {
  scene: Scene;
  camera: Camera;
  update: (moment: Moment) => void;
  /** Share of the usual resolution the scene needs (1 when left out). */
  detail?: number;
};

/** What the scenes share: noise for the flat ones, a soft studio light for the solid ones. */
export type Kit = { noise: DataTexture; environment: () => Texture };

const VERTEX = "in vec3 position;\nvoid main() { gl_Position = vec4(position.xy, 0.0, 1.0); }";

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

export function createKit(renderer: WebGLRenderer): Kit {
  const noise = new DataTexture(grain(), 256, 256, RedFormat, UnsignedByteType);
  noise.wrapS = RepeatWrapping;
  noise.wrapT = RepeatWrapping;
  noise.magFilter = LinearFilter;
  noise.minFilter = LinearFilter;
  noise.needsUpdate = true;
  let environment: Texture | null = null;
  return {
    noise,
    // Made the first time a solid scene needs it: a few milliseconds of work.
    environment: () => {
      if (!environment) {
        const maker = new PMREMGenerator(renderer);
        environment = maker.fromScene(new RoomEnvironment(), 0.04).texture;
        maker.dispose();
      }
      return environment;
    },
  };
}

/** A quad over the whole canvas, painted by its own fragment shader. */
export function cover(fragment: string, uniforms: Record<string, IUniform>, transparent = false) {
  const material = new RawShaderMaterial({
    glslVersion: GLSL3,
    vertexShader: VERTEX,
    fragmentShader: fragment,
    uniforms,
    depthTest: false,
    depthWrite: false,
    transparent,
  });
  const mesh = new Mesh(new PlaneGeometry(2, 2), material);
  mesh.frustumCulled = false;
  return mesh;
}

/** A scene drawn by one shader over the whole canvas (`common.glsl` plus the scene's own). */
export function flatShot(kit: Kit, source: string): Shot {
  const uniforms = {
    u_res: { value: new Vector2() },
    u_time: { value: 0 },
    u_flow: { value: 0 },
    u_seed: { value: 0 },
    u_bass: { value: 0 },
    u_mid: { value: 0 },
    u_high: { value: 0 },
    u_beat: { value: 0 },
    u_energy: { value: 0 },
    u_bright: { value: 0 },
    u_c0: { value: new Vector3() },
    u_c1: { value: new Vector3() },
    u_c2: { value: new Vector3() },
    u_noise: { value: kit.noise },
  };
  const scene = new Scene();
  scene.add(cover(`${common}\n${source}`, uniforms));
  return {
    scene,
    camera: new Camera(),
    update: (moment) => {
      const { feel, calm } = moment;
      uniforms.u_res.value.copy(moment.pixels);
      uniforms.u_time.value = moment.time;
      uniforms.u_flow.value = moment.flow;
      uniforms.u_seed.value = moment.seed;
      uniforms.u_bass.value = calm ? feel.bass * 0.3 : feel.bass;
      uniforms.u_mid.value = feel.mid;
      uniforms.u_high.value = feel.high;
      uniforms.u_beat.value = calm ? 0 : feel.beat;
      uniforms.u_energy.value = feel.energy;
      uniforms.u_bright.value = feel.bright;
      uniforms.u_c0.value.fromArray(moment.colours, 0);
      uniforms.u_c1.value.fromArray(moment.colours, 3);
      uniforms.u_c2.value.fromArray(moment.colours, 6);
    },
  };
}

const BACKDROP = `precision highp float;
uniform vec2 u_res;
uniform vec3 u_c0, u_c1;
uniform float u_glow;
out vec4 colour;
void main() {
  vec2 p = (gl_FragCoord.xy - 0.5 * u_res) / min(u_res.x, u_res.y);
  float r = length(p - vec2(0.0, 0.2));
  vec3 col = mix(u_c0 * 0.05, u_c1 * 0.012, smoothstep(0.0, 1.1, r)) * (1.0 + u_glow);
  colour = vec4(pow(col, vec3(0.4545)), 1.0);
}`;

/** The dark room behind the solid scenes, lit faintly in the cover's colours; the bass warms it. */
export function backdrop() {
  const uniforms = {
    u_res: { value: new Vector2() },
    u_c0: { value: new Vector3() },
    u_c1: { value: new Vector3() },
    u_glow: { value: 0 },
  };
  const mesh = cover(BACKDROP, uniforms);
  mesh.renderOrder = -1;
  return {
    mesh,
    update: (moment: Moment) => {
      uniforms.u_res.value.copy(moment.pixels);
      uniforms.u_c0.value.fromArray(moment.colours, 0);
      uniforms.u_c1.value.fromArray(moment.colours, 3);
      uniforms.u_glow.value = moment.calm ? 0 : 0.5 * moment.feel.bass + 0.4 * moment.feel.beat;
    },
  };
}
