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
} from "three";
import { RoundedBoxGeometry } from "three/addons/geometries/RoundedBoxGeometry.js";
import { backdrop, type Kit, type Shot } from "./kit";

const WHITE = new Color(1, 1, 1);
const FIELD = 35;
/** Half the height the camera sees one unit away, in landscape. */
const SLOPE = Math.tan((FIELD / 2) * (Math.PI / 180));
const DISTANCE = 14;

type Floater = {
  mesh: Mesh;
  /** Across and up, from -1 to 1 of what the camera sees at that depth. */
  across: number;
  up: number;
  depth: number;
  size: number;
  lift: number;
  spin: Vector3;
  phase: number;
  kick: number;
};

/**
 * Glossy shapes (rings, capsules, rounded cubes, spheres) floating up through a dark room,
 * against gravity, turning slowly. They drift on their own; the music hurries them, the bass makes
 * them breathe, a beat gives them a bump and a spin.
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
  const shapes = [
    new TorusGeometry(0.7, 0.26, 24, 64),
    new CapsuleGeometry(0.45, 0.9, 8, 20),
    new RoundedBoxGeometry(1.3, 1.3, 1.3, 5, 0.32),
    new SphereGeometry(0.8, 40, 28),
    new TorusGeometry(0.6, 0.14, 20, 64),
  ];
  const random = (from: number, to: number) => from + Math.random() * (to - from);
  const floaters: Floater[] = Array.from({ length: 16 }, (_, i) => {
    const mesh = new Mesh(shapes[i % shapes.length], materials[i % materials.length]);
    mesh.rotation.set(random(0, 6.3), random(0, 6.3), random(0, 6.3));
    scene.add(mesh);
    return {
      mesh,
      across: random(-1, 1),
      up: random(-1.3, 1.3),
      depth: random(-9, 2),
      size: random(0.55, 1),
      lift: random(0.6, 1.4),
      spin: new Vector3(random(-0.45, 0.45), random(-0.45, 0.45), random(-0.45, 0.45)),
      phase: random(0, 6.3),
      kick: 0,
    };
  });
  const accent = new Color();
  let heard = 0;

  return {
    scene,
    camera,
    update: (moment) => {
      const { dt, feel, calm, colours } = moment;
      const aspect = moment.width / Math.max(1, moment.height);
      if (camera.aspect !== aspect) {
        camera.aspect = aspect;
        // In portrait, a wider view: the screen's width sees what a square screen's would.
        camera.fov = aspect < 1 ? 2 * Math.atan(SLOPE / aspect) * (180 / Math.PI) : FIELD;
        camera.updateProjectionMatrix();
      }
      const slope = Math.tan((camera.fov / 2) * (Math.PI / 180));
      camera.position.set(
        Math.sin(moment.time * 0.05) * 0.8,
        Math.sin(moment.time * 0.037) * 0.4,
        DISTANCE,
      );
      camera.lookAt(0, 0, 0);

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
      for (const floater of floaters) {
        if (beat) floater.kick = 0.6 + 0.4 * Math.random();
        floater.kick *= Math.exp(-dt / 0.35);
        const { kick, mesh } = floater;
        floater.up += dt * (rise * floater.lift + 0.05 * kick);
        const half = slope * (DISTANCE - floater.depth);
        // Out of sight by a whole body before it wraps back to the bottom.
        const edge = 1 + 2.4 / half;
        if (floater.up > edge) {
          floater.up = -edge;
          floater.across = random(-1, 1);
        }
        const sway = Math.sin(moment.time * 0.3 * floater.lift + floater.phase) * 0.3;
        mesh.position.set(
          floater.across * half * aspect * 0.9 + sway,
          floater.up * half,
          floater.depth,
        );
        const turn = dt * (calm ? 0.4 : 1) * (1 + 2.5 * kick);
        mesh.rotation.x += floater.spin.x * turn;
        mesh.rotation.y += floater.spin.y * turn;
        mesh.rotation.z += floater.spin.z * turn;
        mesh.scale.setScalar(floater.size * (1 + 0.05 * (calm ? 0 : feel.bass) + 0.06 * kick));
      }
    },
  };
}
