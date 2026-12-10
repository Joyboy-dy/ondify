import {
  AdditiveBlending,
  BufferAttribute,
  BufferGeometry,
  Color,
  PerspectiveCamera,
  Points,
  Scene,
  ShaderMaterial,
  Vector3,
} from "three";
import { backdrop, type Moment, type Shot } from "./kit";

const FLAKES = 1400;
const SPARKS = 220;
const FIELD = 55;
const WHITE = new Color(1, 1, 1);

const FLAKE_VERTEX = `attribute float seed;
uniform float u_fall, u_wind, u_time, u_aspect, u_scale;
varying float v_near;
const float SLOPE = ${Math.tan((FIELD / 2) * (Math.PI / 180)).toFixed(4)};
void main() {
  // Spread through what the camera sees at each depth, wrapping round as they fall and drift.
  float z = -mix(3.0, 36.0, position.z);
  float high = SLOPE * -z;
  float wide = high * u_aspect;
  float speed = 0.6 + 0.8 * seed;
  float y = (fract(position.y - u_fall * speed / (2.0 * high)) * 2.0 - 1.0) * high * 1.05;
  float sway = sin(u_time * (0.4 + seed) + seed * 40.0) * 0.4;
  float x = (fract(position.x + (u_wind * speed + sway) / (2.0 * wide)) * 2.0 - 1.0) * wide * 1.05;
  vec4 view = modelViewMatrix * vec4(x, y, z, 1.0);
  gl_Position = projectionMatrix * view;
  gl_PointSize = (0.05 + 0.05 * seed) * u_scale / -view.z;
  v_near = 1.0 - position.z;
}`;

const FLAKE_FRAGMENT = `uniform vec3 u_tint;
varying float v_near;
void main() {
  // Near flakes are out of focus: wider, softer, fainter.
  float d = length(gl_PointCoord - 0.5);
  float soft = mix(0.12, 0.45, v_near * v_near);
  gl_FragColor = vec4(u_tint, smoothstep(0.5, 0.5 - soft, d) * mix(0.9, 0.4, v_near * v_near));
}`;

const SPARK_VERTEX = `attribute float seed;
uniform float u_age, u_strength, u_scale;
uniform vec3 u_origin;
varying float v_glow;
void main() {
  // Thrown out fast, slowing down, falling a little as they fade.
  float travel = (1.0 - exp(-u_age * 2.4)) * (1.6 + 2.4 * seed);
  vec3 p = u_origin + position * travel - vec3(0.0, 0.3 * u_age * u_age, 0.0);
  vec4 view = modelViewMatrix * vec4(p, 1.0);
  gl_Position = projectionMatrix * view;
  gl_PointSize = (0.06 + 0.06 * seed) * u_scale / -view.z;
  v_glow = exp(-u_age * 1.6) * u_strength;
}`;

const SPARK_FRAGMENT = `uniform vec3 u_tint;
varying float v_glow;
void main() {
  float a = smoothstep(0.5, 0.0, length(gl_PointCoord - 0.5));
  gl_FragColor = vec4(u_tint, a * a * v_glow);
}`;

function cloud(count: number, place: (values: Float32Array, i: number) => void) {
  const positions = new Float32Array(count * 3);
  const seeds = new Float32Array(count);
  for (let i = 0; i < count; i++) {
    place(positions, i);
    seeds[i] = Math.random();
  }
  const geometry = new BufferGeometry();
  geometry.setAttribute("position", new BufferAttribute(positions, 3));
  geometry.setAttribute("seed", new BufferAttribute(seeds, 1));
  return geometry;
}

/** A display colour (gamma) from the palette's linear one, lifted toward white. */
function glow(target: Color, colours: number[], at: number, white: number) {
  target.fromArray(colours, at);
  target.setRGB(target.r ** 0.4545, target.g ** 0.4545, target.b ** 0.4545);
  return target.lerp(WHITE, white);
}

/**
 * Snow falling through the dark at every depth, the nearest flakes out of focus. The music
 * quickens the fall, the mids push a wind; each beat throws a burst of sparks in the cover's
 * colours. In silence, it just snows.
 */
export function snowShot(): Shot {
  const scene = new Scene();
  const camera = new PerspectiveCamera(FIELD, 1, 0.1, 80);
  const room = backdrop();
  scene.add(room.mesh);

  const flakeUniforms = {
    u_fall: { value: 0 },
    u_wind: { value: 0 },
    u_time: { value: 0 },
    u_aspect: { value: 1 },
    u_scale: { value: 1 },
    u_tint: { value: new Color() },
  };
  const flakes = new Points(
    cloud(FLAKES, (values, i) => values.set([Math.random(), Math.random(), Math.random()], i * 3)),
    new ShaderMaterial({
      vertexShader: FLAKE_VERTEX,
      fragmentShader: FLAKE_FRAGMENT,
      uniforms: flakeUniforms,
      transparent: true,
      depthWrite: false,
      blending: AdditiveBlending,
    }),
  );
  flakes.frustumCulled = false;
  scene.add(flakes);

  // Two bursts take turns, so a new beat never cuts the last one short.
  const sparkGeometry = cloud(SPARKS, (values, i) => {
    const direction = new Vector3().randomDirection();
    values.set([direction.x, direction.y, direction.z * 0.5], i * 3);
  });
  const bursts = [0, 1].map(() => {
    const uniforms = {
      u_age: { value: 9 },
      u_strength: { value: 0 },
      u_scale: { value: 1 },
      u_origin: { value: new Vector3() },
      u_tint: { value: new Color() },
    };
    const points = new Points(
      sparkGeometry,
      new ShaderMaterial({
        vertexShader: SPARK_VERTEX,
        fragmentShader: SPARK_FRAGMENT,
        uniforms,
        transparent: true,
        depthWrite: false,
        blending: AdditiveBlending,
      }),
    );
    points.frustumCulled = false;
    points.visible = false;
    scene.add(points);
    return { points, uniforms };
  });

  let fall = 0;
  let wind = 0;
  let heard = 0;
  let turn = 0;
  let quiet = 9;

  return {
    scene,
    camera,
    update: (moment: Moment) => {
      const { dt, feel, calm, colours } = moment;
      const aspect = moment.width / Math.max(1, moment.height);
      if (camera.aspect !== aspect) {
        camera.aspect = aspect;
        camera.updateProjectionMatrix();
      }
      const scale = moment.pixels.y / (2 * Math.tan((FIELD / 2) * (Math.PI / 180)));
      const slow = calm ? 0.4 : 1;
      fall += dt * slow * (0.55 + 0.6 * feel.energy);
      wind += dt * slow * (0.15 + 1.0 * feel.mid) * Math.sin(moment.time * 0.07 + moment.seed * 6);
      flakeUniforms.u_fall.value = fall;
      flakeUniforms.u_wind.value = wind;
      flakeUniforms.u_time.value = moment.time;
      flakeUniforms.u_aspect.value = aspect;
      flakeUniforms.u_scale.value = scale;
      glow(flakeUniforms.u_tint.value, colours, 6, 0.75);
      room.update(moment);

      quiet += dt;
      if (moment.beats !== heard && !calm && quiet > 0.3) {
        quiet = 0;
        const burst = bursts[turn++ % bursts.length];
        if (burst) {
          const { uniforms } = burst;
          const depth = 12;
          const high = depth * Math.tan((FIELD / 2) * (Math.PI / 180));
          uniforms.u_origin.value.set(
            (Math.random() - 0.5) * high * aspect,
            (Math.random() - 0.5) * high * 0.8,
            -depth,
          );
          uniforms.u_age.value = 0;
          uniforms.u_strength.value = 0.5 + 0.7 * feel.energy;
          glow(uniforms.u_tint.value, colours, turn % 2 ? 3 : 6, 0.3);
        }
      }
      heard = moment.beats;
      for (const { points, uniforms } of bursts) {
        uniforms.u_age.value += dt;
        uniforms.u_scale.value = scale;
        points.visible = uniforms.u_age.value < 3;
      }
    },
  };
}
