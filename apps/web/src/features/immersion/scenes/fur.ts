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
import type { Shot } from "./kit";

/** Layers of the fur, from the cloth to the tips: each draws a slice of every strand. */
const SHELLS = 28;
/** Strand length, and strands per unit of cloth across. */
const LENGTH = 0.42;
const DENSITY = 11;

const VERTEX = `precision highp float;
in vec3 position;
uniform mat4 modelViewMatrix, projectionMatrix;
uniform float u_flow, u_time, u_seed, u_bass, u_mid, u_high;
uniform vec4 u_ripple[2];
out vec2 v_spot;
flat out float v_layer;
out vec3 v_normal;
out vec3 v_world;
out float v_stir;

// Long, slow swells of the cloth; the bass makes them deeper.
float swell(vec2 p) {
  float t = u_flow * 0.12;
  float s = u_seed * 6.283;
  float h = 0.5 * sin(p.x * 0.33 + t + s)
    + 0.4 * sin(p.y * 0.47 - t * 0.8 + p.x * 0.18 + s * 0.5)
    + 0.15 * sin((p.x + p.y) * 0.9 + t * 1.4);
  return h * (0.5 + 0.35 * u_bass);
}

void main() {
  vec2 p = position.xy;
  float layer = float(gl_InstanceID) / ${SHELLS - 1}.0;
  float e = 0.06;
  vec3 n = normalize(vec3(
    swell(p - vec2(e, 0.0)) - swell(p + vec2(e, 0.0)),
    swell(p - vec2(0.0, e)) - swell(p + vec2(0.0, e)),
    2.0 * e
  ));
  // Each beat sends a ring out through the fur: it lifts the cloth and combs the strands outward.
  vec2 comb = vec2(0.0);
  float stir = 0.0;
  for (int i = 0; i < 2; i++) {
    vec4 r = u_ripple[i];
    vec2 d = p - r.xy;
    float dist = length(d) + 1e-4;
    float ring = r.w * exp(-r.z * 1.3) * exp(-pow((dist - r.z * 5.0) / 0.9, 2.0));
    comb += d / dist * ring;
    stir += ring;
  }
  // A breeze through the fur, stronger with the mids; the highs make the tips tremble.
  vec2 wind = vec2(
    sin(p.y * 0.42 + u_flow * 0.35 + u_seed * 4.0),
    cos(p.x * 0.31 - u_flow * 0.3)
  ) * (0.15 + 0.5 * u_mid);
  vec2 tremble = vec2(
    sin(u_time * 31.0 + p.x * 9.0 + p.y * 5.0),
    cos(u_time * 27.0 + p.y * 8.0 - p.x * 4.0)
  ) * 0.12 * u_high;
  vec2 bend = vec2(0.0, 0.12) + wind + tremble + comb * 1.4;
  vec3 world = vec3(p, swell(p) + 0.22 * stir)
    + n * layer * ${LENGTH}
    + vec3(bend, 0.0) * layer * layer * ${LENGTH};
  v_spot = p;
  v_layer = layer;
  v_normal = n;
  v_world = world;
  v_stir = stir;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(world, 1.0);
}`;

const FRAGMENT = `precision highp float;
in vec2 v_spot;
flat in float v_layer;
in vec3 v_normal;
in vec3 v_world;
in float v_stir;
uniform vec3 u_c0, u_c1, u_c2, u_eye;
uniform float u_seed, u_bass;
out vec4 colour;

float hash(vec2 p) {
  p = fract(p * vec2(123.34, 456.21));
  p += dot(p, p + 45.32);
  return fract(p.x * p.y);
}

float blot(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  vec2 u = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), u.x),
             mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), u.x), u.y);
}

/** How much of a strand covers this point of the layer: one per cell, off centre, of its own
 * length, thinning to its tip. */
float strand(vec2 grid) {
  vec2 cell = floor(grid);
  float tall = 0.55 + 0.45 * hash(cell + 3.1);
  vec2 centre = (vec2(hash(cell), hash(cell + 17.3)) - 0.5) * 0.4;
  float radius = 0.5 * (1.0 - pow(v_layer / tall, 1.6));
  float edge = 0.5 * length(fwidth(grid));
  return smoothstep(radius + edge, radius - edge, length(fract(grid) - 0.5 - centre)) * step(v_layer, tall);
}

void main() {
  // Strands from two grids, one turned and shifted: a single grid shows its rows where the fur
  // stands up straight.
  vec2 spot = v_spot * ${DENSITY}.0;
  float both = max(strand(spot), strand(mat2(0.8, -0.6, 0.6, 0.8) * spot * 0.93 + 0.37));
  float cover = v_layer < 0.001 ? 1.0 : both;
  if (cover < 0.02) discard;

  vec3 fur = mix(u_c0, u_c1, smoothstep(0.25, 0.75, blot(v_spot * 0.18 + u_seed * 13.0)));
  // Frosted tips, dark roots where the light does not reach.
  fur = mix(fur, mix(u_c2, vec3(1.0), 0.35), v_layer * v_layer * 0.55);
  float shade = mix(0.12, 1.0, pow(v_layer, 0.8));
  float lit = 0.2 + 0.8 * smoothstep(-0.2, 1.0, dot(v_normal, normalize(vec3(-0.5, 0.6, 0.6))));
  float sheen = pow(1.0 - max(dot(v_normal, normalize(u_eye - v_world)), 0.0), 3.0);
  vec3 col = fur * shade * lit * (1.0 + 0.35 * u_bass + 0.8 * v_stir) + u_c2 * sheen * v_layer * 0.6;
  col *= 1.0 - smoothstep(11.0, 17.0, distance(u_eye, v_world));
  colour = vec4(pow(1.0 - exp(-col * 1.6), vec3(0.4545)), cover);
}`;

/**
 * A soft furry cloth seen from above, rolling in long slow swells. The bass deepens them, the
 * mids blow a breeze through the fur, the highs make the tips tremble, and each beat sends a ring
 * through it that lifts the cloth and combs the strands outward. In silence, it just breathes.
 */
export function furShot(): Shot {
  const scene = new Scene();
  const camera = new PerspectiveCamera(40, 1, 0.1, 60);
  camera.up.set(0, 0, 1);

  // One cloth, drawn once per layer.
  const plane = new PlaneGeometry(30, 18, 150, 90).translate(0, 2, 0);
  const sheet = new InstancedBufferGeometry();
  sheet.setIndex(plane.index);
  sheet.setAttribute("position", plane.getAttribute("position"));
  sheet.instanceCount = SHELLS;
  const ripples = [new Vector4(0, 0, 9, 0), new Vector4(0, 0, 9, 0)];
  const uniforms = {
    u_flow: { value: 0 },
    u_time: { value: 0 },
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
    }),
  );
  cloth.frustumCulled = false;
  scene.add(cloth);

  let heard = 0;
  let turn = 0;
  let quiet = 9;

  return {
    scene,
    camera,
    update: (moment) => {
      const { dt, feel, calm, colours } = moment;
      const aspect = moment.width / Math.max(1, moment.height);
      if (camera.aspect !== aspect) {
        camera.aspect = aspect;
        camera.updateProjectionMatrix();
      }
      camera.position.set(Math.sin(moment.time * 0.04) * 0.6, -6, 10);
      camera.lookAt(0, 0.5, 0);

      uniforms.u_flow.value = moment.flow;
      uniforms.u_time.value = moment.time;
      uniforms.u_seed.value = moment.seed;
      uniforms.u_bass.value = calm ? feel.bass * 0.3 : feel.bass;
      uniforms.u_mid.value = feel.mid;
      uniforms.u_high.value = calm ? 0 : feel.high;
      uniforms.u_c0.value.fromArray(colours, 0);
      uniforms.u_c1.value.fromArray(colours, 3);
      uniforms.u_c2.value.fromArray(colours, 6);

      quiet += dt;
      if (moment.beats !== heard && !calm && quiet > 0.3) {
        quiet = 0;
        const ripple = ripples[turn++ % ripples.length];
        ripple?.set((Math.random() - 0.5) * 12, Math.random() * 6 - 2, 0, 0.5 + 0.6 * feel.energy);
      }
      heard = moment.beats;
      for (const ripple of ripples) ripple.z += dt;
    },
  };
}
