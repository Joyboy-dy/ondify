import {
  CapsuleGeometry,
  Color,
  DirectionalLight,
  Fog,
  HemisphereLight,
  Mesh,
  MeshPhysicalMaterial,
  PerspectiveCamera,
  Scene,
  SphereGeometry,
  TorusGeometry,
  Vector3,
  Vector4,
  type BufferGeometry,
} from "three";
import { RoundedBoxGeometry } from "three/addons/geometries/RoundedBoxGeometry.js";
import { collide, pose, ring, solid, type Solid } from "./contact";
import { backdrop, type Kit, type Shot } from "./kit";

const WHITE = new Color(1, 1, 1);
const FIELD = 35;
/** Half the height the camera sees one unit away, in landscape. */
const SLOPE = Math.tan((FIELD / 2) * (Math.PI / 180));
const DISTANCE = 14;
/** How deep the shapes float, nearest last. */
const FAR = -9;
const NEAR = 2;
/** Seconds for a shape knocked off its course to drift again as before. */
const SETTLE = 1.5;

type Floater = Solid & {
  mesh: Mesh;
  size: number;
  lift: number;
  spin: Vector3;
  phase: number;
  kick: number;
};

/** A box's balls: one in the middle for its faces, one in each rounded corner. */
const corners = [-1, 1].flatMap((x) =>
  [-1, 1].flatMap((y) => [-1, 1].map((z) => new Vector4(x * 0.33, y * 0.33, z * 0.33, 0.32))),
);

/** Each shape, the balls that fill it (to feel where it touches), and its volume (for its mass). */
const BODIES: { make: () => BufferGeometry; balls: Vector4[]; volume: number }[] = [
  { make: () => new TorusGeometry(0.7, 0.26, 24, 64), balls: ring(0.7, 0.26, 14), volume: 0.93 },
  {
    make: () => new CapsuleGeometry(0.45, 0.9, 8, 20),
    balls: [-0.45, -0.15, 0.15, 0.45].map((y) => new Vector4(0, y, 0, 0.45)),
    volume: 0.95,
  },
  {
    make: () => new RoundedBoxGeometry(1.3, 1.3, 1.3, 5, 0.32),
    balls: [new Vector4(0, 0, 0, 0.72), ...corners],
    volume: 2,
  },
  { make: () => new SphereGeometry(0.8, 40, 28), balls: [new Vector4(0, 0, 0, 0.8)], volume: 2.14 },
  { make: () => new TorusGeometry(0.6, 0.14, 20, 64), balls: ring(0.6, 0.14, 20), volume: 0.23 },
];

/**
 * Glossy shapes (rings, capsules, rounded cubes, spheres) floating up through a dark room,
 * against gravity, turning slowly. They drift on their own; the music hurries them, the bass makes
 * them breathe, a beat gives them a bump and a spin. They never pass through each other: they
 * knock and bounce apart, the lighter one pushed further, and turn a little from the knock.
 */
export function shapesShot(kit: Kit): Shot {
  const scene = new Scene();
  scene.environment = kit.environment();
  scene.environmentIntensity = 0.9;
  scene.fog = new Fog(0x000000, 14, 30);
  const camera = new PerspectiveCamera(FIELD, 1, 0.1, 60);
  const sky = new HemisphereLight(0xffffff, 0x000000, 0.6);
  const key = new DirectionalLight(0xffffff, 2.6);
  key.position.set(4, 7, 6);
  const rim = new DirectionalLight(0xffffff, 2);
  rim.position.set(-6, -3, -6);
  const room = backdrop();
  scene.add(sky, key, rim, room.mesh);

  const materials = [0, 1, 2, 3].map(
    () => new MeshPhysicalMaterial({ roughness: 0.14, clearcoat: 1, clearcoatRoughness: 0.05 }),
  );
  const geometries = BODIES.map((body) => body.make());
  const random = (from: number, to: number) => from + Math.random() * (to - from);
  const floaters: Floater[] = Array.from({ length: 16 }, (_, i) => {
    const body = BODIES[i % BODIES.length];
    const mesh = new Mesh(geometries[i % geometries.length], materials[i % materials.length]);
    mesh.rotation.set(random(0, 6.3), random(0, 6.3), random(0, 6.3));
    scene.add(mesh);
    const size = random(0.55, 1);
    return {
      ...solid(body?.balls ?? [], (body?.volume ?? 1) * size ** 3),
      mesh,
      size,
      lift: random(0.6, 1.4),
      spin: new Vector3(random(-0.45, 0.45), random(-0.45, 0.45), random(-0.45, 0.45)),
      phase: random(0, 6.3),
      kick: 0,
    };
  });
  const accent = new Color();
  const want = new Vector3();
  const axis = new Vector3();
  let heard = 0;
  let placed = false;
  let aspect = 1;
  let slope = SLOPE;

  /** Half the height the camera sees at a depth. */
  const halfAt = (depth: number) => slope * (DISTANCE - depth);
  /** Puts a shape somewhere free: anywhere in view at first, then just below it. */
  const place = (floater: Floater, below: boolean) => {
    for (let tries = 0; tries < 12; tries++) {
      const depth = random(FAR, NEAR);
      const half = halfAt(depth);
      floater.at.set(
        random(-1, 1) * half * aspect * 0.9,
        below ? -half - 2.4 : random(-1.3, 1.3) * half,
        depth,
      );
      const free = floaters.every(
        (other) =>
          other === floater || other.at.distanceTo(floater.at) > floater.size + other.size + 0.4,
      );
      if (free) break;
    }
    floater.speed.set(0, 0, 0);
  };

  return {
    scene,
    camera,
    update: (moment) => {
      const { dt, feel, calm, colours } = moment;
      const wide = moment.width / Math.max(1, moment.height);
      if (camera.aspect !== wide) {
        camera.aspect = wide;
        // In portrait, a wider view: the screen's width sees what a square screen's would.
        camera.fov = wide < 1 ? 2 * Math.atan(SLOPE / wide) * (180 / Math.PI) : FIELD;
        camera.updateProjectionMatrix();
      }
      aspect = wide;
      slope = Math.tan((camera.fov / 2) * (Math.PI / 180));
      camera.position.set(
        Math.sin(moment.time * 0.05) * 0.8,
        Math.sin(moment.time * 0.037) * 0.4,
        DISTANCE,
      );
      camera.lookAt(0, 0, 0);
      if (!placed) {
        for (const floater of floaters) place(floater, false);
        placed = true;
      }

      // The three cover colours and a fourth, pearl tinted by the accent.
      accent.fromArray(colours, 6);
      materials.forEach((material, i) => {
        if (i < 3) material.color.fromArray(colours, i * 3);
        else material.color.copy(WHITE).lerp(accent, 0.4);
      });
      sky.color.fromArray(colours, 3).lerp(WHITE, 0.5);
      sky.groundColor.fromArray(colours, 0).multiplyScalar(0.15);
      rim.color.fromArray(colours, 6);
      room.update(moment);

      const beat = !calm && moment.beats !== heard;
      heard = moment.beats;
      const rise = (calm ? 0.012 : 0.025) * (0.6 + 1.2 * feel.energy);
      const settle = 1 - Math.exp(-dt / SETTLE);
      for (const floater of floaters) {
        const { at, mesh, speed, wobble } = floater;
        if (beat) {
          floater.kick = 0.6 + 0.4 * Math.random();
          speed.y += 0.12 * floater.kick;
          speed.x += (Math.random() - 0.5) * 0.1;
        }
        floater.kick *= Math.exp(-dt / 0.35);
        // Each drifts up at its own pace, swaying, and is drawn back gently into view.
        const half = halfAt(at.z);
        const side = half * aspect * 0.9;
        want.set(
          0.09 * floater.lift * Math.cos(moment.time * 0.3 * floater.lift + floater.phase) -
            0.4 * (at.x - Math.min(side, Math.max(-side, at.x))),
          rise * floater.lift * half,
          -0.4 * (at.z - Math.min(NEAR, Math.max(FAR, at.z))),
        );
        speed.lerp(want, settle);
        at.addScaledVector(speed, dt);

        const turn = dt * (calm ? 0.4 : 1) * (1 + 2.5 * floater.kick);
        mesh.rotation.x += floater.spin.x * turn;
        mesh.rotation.y += floater.spin.y * turn;
        mesh.rotation.z += floater.spin.z * turn;
        const knock = wobble.length();
        if (knock > 1e-4) mesh.rotateOnWorldAxis(axis.copy(wobble).divideScalar(knock), knock * dt);
        wobble.multiplyScalar(Math.exp(-dt / 3));
        const scale = floater.size * (1 + 0.05 * (calm ? 0 : feel.bass) + 0.06 * floater.kick);
        mesh.scale.setScalar(scale);
        pose(floater, mesh.quaternion, scale);
      }

      // Twice over, so a shape pushed into a third one is pushed out again.
      for (let pass = 0; pass < 2; pass++)
        for (let i = 0; i < floaters.length; i++)
          for (let j = i + 1; j < floaters.length; j++) {
            const a = floaters[i];
            const b = floaters[j];
            if (a && b) collide(a, b);
          }

      for (const floater of floaters) {
        // Out of sight by a whole body: it comes back from below.
        if (floater.at.y > halfAt(floater.at.z) + 2.4) place(floater, true);
        floater.mesh.position.copy(floater.at);
      }
    },
  };
}
