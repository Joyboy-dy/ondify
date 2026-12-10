import {
  GLSL3,
  InstancedBufferGeometry,
  Mesh,
  PerspectiveCamera,
  PlaneGeometry,
  RawShaderMaterial,
  Scene,
  Vector3,
  Vector4,
} from "three";
import { follow } from "../analysis";
import type { Shot } from "./kit";

/** Layers of the fur, from the cloth to the tips: each draws a slice of every strand. */
const SHELLS = 12;
/** Strand length, and strands per unit of cloth across. */
const LENGTH = 0.42;
const DENSITY = 11;
/** Rings that a beat can send through the fur at once. */
const RINGS = 3;

const HASH = `float hash(vec2 p) {
  p = fract(p * vec2(123.34, 456.21));
  p += dot(p, p + 45.32);
  return fract(p.x * p.y);
}`;

// Everything that changes slowly across the cloth (its shape, the wind, the light) is worked out
// once per vertex: the fragments only cut the strands out.
const VERTEX = `precision highp float;
in vec3 position;
uniform mat4 modelViewMatrix, projectionMatrix;
uniform float u_drift, u_seed, u_bass, u_mid, u_high;
uniform vec4 u_ripple[${RINGS}];
uniform vec3 u_c0, u_c1, u_c2, u_eye;
out vec2 v_spot;
flat out float v_layer;
out vec3 v_colour;

${HASH}

float blot(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  vec2 u = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), u.x),
             mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), u.x), u.y);
}

/** The cloth's long, slow swells (height, then slope across and along); the bass deepens them. */
vec3 swell(vec2 p) {
  float t = u_drift * 0.15;
  float s = u_seed * 6.283;
  float a = p.x * 0.33 + t + s;
  float b = p.y * 0.47 - t * 0.8 + p.x * 0.18 + s * 0.5;
  float c = (p.x + p.y) * 0.9 + t * 1.4;
  return (0.45 + 0.3 * u_bass) * vec3(
    0.5 * sin(a) + 0.4 * sin(b) + 0.15 * sin(c),
    0.165 * cos(a) + 0.072 * cos(b) + 0.135 * cos(c),
    0.188 * cos(b) + 0.135 * cos(c));
}

void main() {
  vec2 p = position.xy;
  float layer = float(gl_InstanceID) / ${SHELLS - 1}.0;
  vec3 shape = swell(p);
  vec3 n = normalize(vec3(-shape.y, -shape.z, 1.0));

  // Gusts roll across the fur in long bands, like wind over a field, and lay it down as they pass.
  vec2 d1 = vec2(0.6, 0.8);
  vec2 d2 = vec2(-0.45, 0.89);
  float along = 0.65 + 0.35 * sin(dot(p, vec2(d1.y, -d1.x)) * 0.28 + u_drift * 0.2);
  float g1 = pow(0.5 + 0.5 * sin(dot(p, d1) * 0.5 - u_drift * 1.1 + u_seed * 9.0), 3.0) * along;
  float g2 = pow(0.5 + 0.5 * sin(dot(p, d2) * 0.8 - u_drift * 1.5 + 2.0), 4.0);
  float push = 0.3 + 0.6 * u_mid;
  vec2 lean = (d1 * g1 + d2 * g2 * 0.6) * push;
  float laid = min(1.0, (g1 + 0.6 * g2) * push);

  // A beat sends a soft ring out through the fur: it lifts the cloth and combs the strands outward.
  vec2 comb = vec2(0.0);
  float stir = 0.0;
  for (int i = 0; i < ${RINGS}; i++) {
    vec4 r = u_ripple[i];
    vec2 d = p - r.xy;
    float dist = length(d) + 1e-3;
    float off = (dist - r.z * 3.2) / 1.4;
    float ring = r.w * smoothstep(0.0, 0.4, r.z) * exp(-r.z * 1.1 - off * off);
    comb += d / dist * ring;
    stir += ring;
  }

  vec2 bend = vec2(0.03 * sin(u_drift * 0.6), 0.12) + lean + comb * 0.8;
  vec3 world = vec3(p, shape.x + 0.15 * stir)
    + n * layer * ${LENGTH} * (1.0 - 0.3 * laid)
    + vec3(bend, 0.0) * layer * layer * ${LENGTH};

  vec3 fur = mix(u_c0, u_c1, smoothstep(0.25, 0.75, blot(p * 0.18 + u_seed * 13.0)));
  // Frosted tips, dark roots where the light does not reach.
  fur = mix(fur, mix(u_c2, vec3(1.0), 0.35), layer * layer * 0.55);
  float shade = mix(0.12, 1.0, pow(layer, 0.8));
  float lit = 0.2 + 0.8 * smoothstep(-0.2, 1.0, dot(n, normalize(vec3(-0.5, 0.6, 0.6))));
  float sheen = pow(1.0 - max(dot(n, normalize(u_eye - world)), 0.0), 3.0);
  // Fur laid down by a gust turns its side to the light: the sheen rolls with the wind, and the
  // highs make it glisten.
  vec3 col = fur * shade * lit * (1.0 + 0.25 * u_bass + 0.5 * stir)
    + u_c2 * layer * (0.6 * sheen + 0.4 * laid * (0.5 + 0.7 * u_high));
  col *= 1.0 - smoothstep(11.0, 17.0, distance(u_eye, world));

  v_spot = p;
  v_layer = layer;
  v_colour = pow(1.0 - exp(-col * 1.6), vec3(0.4545));
  gl_Position = projectionMatrix * modelViewMatrix * vec4(world, 1.0);
}`;

const FRAGMENT = `precision highp float;
in vec2 v_spot;
flat in float v_layer;
in vec3 v_colour;
out vec4 colour;

${HASH}

/** How much of a strand covers this point of the layer, and how light it is: one per cell, off
 * centre, of its own length, thinning to its tip. */
vec2 strand(vec2 grid) {
  vec2 cell = floor(grid);
  float tall = hash(cell + 3.1);
  float top = 0.55 + 0.45 * tall;
  vec2 centre = (vec2(hash(cell), hash(cell + 17.3)) - 0.5) * 0.4;
  float radius = 0.5 * (1.0 - pow(min(v_layer / top, 1.0), 1.6));
  float edge = 0.5 * length(fwidth(grid));
  float cover = smoothstep(radius + edge, radius - edge, length(fract(grid) - 0.5 - centre));
  return vec2(cover * step(v_layer, top), 0.85 + 0.25 * tall);
}

void main() {
  vec3 col = v_colour;
  float cover = 1.0;
  if (v_layer > 0.0) {
    // Strands from two grids, one turned and shifted: a single grid shows its rows where the fur
    // stands up straight.
    vec2 spot = v_spot * ${DENSITY}.0;
    vec2 a = strand(spot);
    vec2 b = strand(mat2(0.8, -0.6, 0.6, 0.8) * spot * 0.93 + 0.37);
    vec2 s = a.x >= b.x ? a : b;
    cover = s.x;
    if (cover < 0.02) discard;
    col *= s.y;
  }
  colour = vec4(col, cover);
}`;

/**
 * A soft furry cloth seen from above, rolling in long slow swells while gusts of wind sweep across
 * it, laying the fur down in travelling bands of sheen. The music moves it gently: the bass
 * deepens the swells, the mids strengthen the wind, the highs make the sheen glisten, and a beat
 * sends a soft ring through the fur. Everything follows the music slowly, so the fur sways rather
 * than twitches; in silence, it just breathes.
 */
export function furShot(): Shot {
  const scene = new Scene();
  const camera = new PerspectiveCamera(40, 1, 0.1, 60);
  camera.up.set(0, 0, 1);

  // One cloth, drawn once per layer.
  const plane = new PlaneGeometry(30, 18, 120, 72).translate(0, 2, 0);
  const sheet = new InstancedBufferGeometry();
  sheet.setIndex(plane.index);
  sheet.setAttribute("position", plane.getAttribute("position"));
  sheet.instanceCount = SHELLS;
  const ripples = Array.from({ length: RINGS }, () => new Vector4(0, 0, 9, 0));
  const uniforms = {
    u_drift: { value: 0 },
    u_seed: { value: 0 },
    u_bass: { value: 0 },
    u_mid: { value: 0 },
    u_high: { value: 0 },
    u_ripple: { value: ripples },
    u_c0: { value: new Vector3() },
    u_c1: { value: new Vector3() },
    u_c2: { value: new Vector3() },
    u_eye: { value: camera.position },
  };
  const cloth = new Mesh(
    sheet,
    new RawShaderMaterial({
      glslVersion: GLSL3,
      vertexShader: VERTEX,
      fragmentShader: FRAGMENT,
      uniforms,
      // Soft strand edges where the canvas has several samples per pixel.
      alphaToCoverage: true,
      // The layers come in order from the cloth up, and the camera never sees under a swell: each
      // layer lies over the ones before, with no depth to test or write.
      depthTest: false,
      depthWrite: false,
    }),
  );
  cloth.frustumCulled = false;
  scene.add(cloth);

  let bass = 0;
  let mid = 0;
  let high = 0;
  let energy = 0;
  let drift = 0;
  let heard = 0;
  let turn = 0;
  let quiet = 9;

  return {
    scene,
    camera,
    // Soft enough to be drawn with fewer pixels: 14 full layers are a lot for a small graphics chip.
    detail: 0.7,
    update: (moment) => {
      const { dt, feel, calm, colours } = moment;
      const aspect = moment.width / Math.max(1, moment.height);
      if (camera.aspect !== aspect) {
        camera.aspect = aspect;
        camera.updateProjectionMatrix();
      }
      camera.position.set(Math.sin(moment.time * 0.04) * 0.6, -6, 10);
      camera.lookAt(0, 0.5, 0);

      // The fur hears the music late and lets go of it slowly: it sways instead of twitching on
      // every kick, and its wind keeps a steady pace instead of lurching on the beat.
      bass = follow(bass, calm ? feel.bass * 0.3 : feel.bass, dt, 0.45, 1.2);
      mid = follow(mid, calm ? 0 : feel.mid, dt, 0.6, 1.6);
      high = follow(high, calm ? 0 : feel.high, dt, 0.2, 0.6);
      energy = follow(energy, feel.energy, dt, 1, 2.5);
      drift += dt * (calm ? 0.05 : 0.3 + 0.7 * energy);

      uniforms.u_drift.value = drift;
      uniforms.u_seed.value = moment.seed;
      uniforms.u_bass.value = bass;
      uniforms.u_mid.value = mid;
      uniforms.u_high.value = high;
      uniforms.u_c0.value.fromArray(colours, 0);
      uniforms.u_c1.value.fromArray(colours, 3);
      uniforms.u_c2.value.fromArray(colours, 6);

      // A ring is reused only once it has faded, so none vanishes mid-way.
      quiet += dt;
      if (moment.beats !== heard && !calm && quiet > 0.8) {
        quiet = 0;
        const ripple = ripples[turn++ % RINGS];
        ripple?.set((Math.random() - 0.5) * 12, Math.random() * 6 - 2, 0, 0.4 + 0.5 * feel.energy);
      }
      heard = moment.beats;
      for (const ripple of ripples) ripple.z += dt;
    },
  };
}
