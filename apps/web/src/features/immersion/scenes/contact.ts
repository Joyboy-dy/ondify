import { Vector3, Vector4, type Quaternion } from "three";

/** A solid as the physics sees it: a few balls that fill its shape, and how it moves. */
export type Solid = {
  at: Vector3;
  speed: Vector3;
  /** Turning given by knocks, in radians a second about each axis. */
  wobble: Vector3;
  mass: number;
  /** The balls that fill it, around its centre at rest: x, y, z and radius. */
  shape: readonly Vector4[];
  /** The same balls as it lies now, turned and scaled, and the radius that holds them all. */
  balls: Vector4[];
  reach: number;
};

/** How much of their closing speed two solids keep when they bounce apart. */
const BOUNCE = 0.5;

export function solid(shape: readonly Vector4[], mass: number): Solid {
  return {
    at: new Vector3(),
    speed: new Vector3(),
    wobble: new Vector3(),
    mass,
    shape,
    balls: shape.map((ball) => ball.clone()),
    reach: 0,
  };
}

/** Balls along a ring lying around the z axis, as a torus does. */
export function ring(radius: number, tube: number, count: number) {
  return Array.from({ length: count }, (_, i) => {
    const angle = (i / count) * Math.PI * 2;
    return new Vector4(Math.cos(angle) * radius, Math.sin(angle) * radius, 0, tube);
  });
}

const spot = new Vector3();

/** Turns and scales the solid's balls to how it lies now. */
export function pose(body: Solid, turn: Quaternion, scale: number) {
  body.reach = 0;
  body.balls.forEach((ball, i) => {
    const rest = body.shape[i];
    if (!rest) return;
    spot.set(rest.x, rest.y, rest.z).applyQuaternion(turn).multiplyScalar(scale);
    ball.set(spot.x, spot.y, spot.z, rest.w * scale);
    body.reach = Math.max(body.reach, spot.length() + ball.w);
  });
}

const normal = new Vector3();
const touch = new Vector3();
const arm = new Vector3();
const twist = new Vector3();

/**
 * Where two solids overlap, pushes them apart (the lighter one further) and bounces them off each
 * other; struck off its centre, each starts to turn. A ball can pass through a ring's hole: only
 * the balls that fill each shape touch. Returns whether they touched.
 */
export function collide(a: Solid, b: Solid) {
  const dx = b.at.x - a.at.x;
  const dy = b.at.y - a.at.y;
  const dz = b.at.z - a.at.z;
  const reach = a.reach + b.reach;
  if (dx * dx + dy * dy + dz * dz >= reach * reach) return false;

  // The deepest overlap between a ball of each.
  let depth = 0;
  for (const p of a.balls) {
    for (const q of b.balls) {
      const x = dx + q.x - p.x;
      const y = dy + q.y - p.y;
      const z = dz + q.z - p.z;
      const sum = p.w + q.w;
      const apart = Math.sqrt(x * x + y * y + z * z);
      if (sum - apart <= depth) continue;
      depth = sum - apart;
      if (apart > 1e-6) normal.set(x / apart, y / apart, z / apart);
      else normal.set(dx, dy, dz + 1e-6).normalize();
      // Halfway through the overlap, from a's centre.
      touch.set(p.x, p.y, p.z).addScaledVector(normal, p.w - depth / 2);
    }
  }
  if (depth === 0) return false;

  const total = a.mass + b.mass;
  a.at.addScaledVector(normal, (-depth * b.mass) / total);
  b.at.addScaledVector(normal, (depth * a.mass) / total);
  const closing =
    (b.speed.x - a.speed.x) * normal.x +
    (b.speed.y - a.speed.y) * normal.y +
    (b.speed.z - a.speed.z) * normal.z;
  if (closing < 0) {
    const push = (-(1 + BOUNCE) * closing) / (1 / a.mass + 1 / b.mass);
    a.speed.addScaledVector(normal, -push / a.mass);
    b.speed.addScaledVector(normal, push / b.mass);
    // Each turns about its centre, as a ball of its size would.
    twist.crossVectors(touch, normal).multiplyScalar(-push / (0.4 * a.mass * a.reach * a.reach));
    a.wobble.add(twist);
    arm.set(touch.x - dx, touch.y - dy, touch.z - dz);
    twist.crossVectors(arm, normal).multiplyScalar(push / (0.4 * b.mass * b.reach * b.reach));
    b.wobble.add(twist);
  }
  return true;
}
