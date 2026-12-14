import type { MotionQuat as Q, MotionVec as V } from "@scenurgy/asset-sdk";

/** Bind deltas. Shared constants and all function results are immutable tuples. */
export const rest: Q = [0, 0, 0, 1];
/** Also the origin of the unshifted ground plane. */
export const zero: V = [0, 0, 0];

/** @param x - Scalar. @param low - Inclusive floor. @param high - Inclusive ceiling.
 * @returns Value in the closed interval, defaulting to a mixing fraction. */
export const clamp = (x: number, low = 0, high = 1) => Math.min(high, Math.max(low, x));

/** @param x - Unit time. @returns Saturated minimum-jerk path with stationary ends.
 * A fifth order polynomial gives zero first and second derivatives at both joins. */
export function ease(x: number) {
  const t = clamp(x);
  return t * t * t * (10 + t * (6 * t - 15));
}

/** @param a - Origin. @param b - Displacement in matching axes. @returns Endpoint. */
export const add = (a: V, b: V): V => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
/** @param a - Destination. @param b - Origin. @returns Displacement. */
export const sub = (a: V, b: V): V => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
/** @param a - Input vector. @param s - Scalar. @returns Scaled vector. */
export const scale = (a: V, s: number): V => [a[0] * s, a[1] * s, a[2] * s];
/** @param a - Start. @param b - End. @param t - Fraction. @returns Affine interpolation. */
export const mix = (a: V, b: V, t: number): V => add(a, scale(sub(b, a), t));
/** @param a - First vector. @param b - Second vector. @returns Signed inner product. */
export const dot = (a: V, b: V) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
/** @param a - First vector. @param b - Second vector. @returns Right-handed area normal. */
export const cross = (a: V, b: V): V => [
  a[1] * b[2] - a[2] * b[1],
  a[2] * b[0] - a[0] * b[2],
  a[0] * b[1] - a[1] * b[0],
];
/** @param a - Input vector. @returns Euclidean length in the same units. */
export const length = (a: V) => Math.sqrt(dot(a, a));
/** @param a - Vector. @param fallback - Unit direction when length is below
 * numerical resolution (0.1 nanometres for positions). @returns Unit vector. */
export function unit(a: V, fallback: V): V {
  const n = length(a);
  return n < 1e-10 ? fallback : scale(a, 1 / n);
}

/** @param n - Unit normal. @returns A reproducible unit tangent even at a pole.
 * Choose a basis vector at least 45 degrees away to keep normalization stable. */
export function tangent(n: V): V {
  return unit(cross(Math.abs(n[0]) < Math.SQRT1_2 ? [1, 0, 0] : [0, 1, 0], n), [0, 0, 1]);
}

/** @param q - Unit proper rotation. @returns Inverse rotation via conjugation. */
export const inverse = ([x, y, z, w]: Q): Q => [-x, -y, -z, w];

/** Hamilton product. @param a - Parent basis. @param b - Child rotation.
 * @returns Child-to-reference rotation. This is the angular part of SDK composePoses. */
export function multiply([x, y, z, w]: Q, [a, b, c, d]: Q): Q {
  return [
    w * a + x * d + y * c - z * b,
    w * b - x * c + y * d + z * a,
    w * c + x * b - y * a + z * d,
    w * d - x * a - y * b - z * c,
  ];
}

/** @param q - Nonzero XYZW tuple. @returns Unit quaternion with sign preserved. */
export function normalize([x, y, z, w]: Q): Q {
  const s = 1 / Math.sqrt(x * x + y * y + z * z + w * w);
  return [x * s, y * s, z * s, w * s];
}

/** @param n - Unit rotation axis. @param angle - Right-handed angle in radians.
 * @returns XYZW quaternion. Opposite signs represent the same physical rotation. */
export function axis(n: V, angle: number): Q {
  const s = Math.sin(angle / 2);
  return [n[0] * s, n[1] * s, n[2] * s, Math.cos(angle / 2)];
}

/** @param angles - Extrinsic XYZ radians. @returns qZ qY qX as in the native rig.
 * The half-angle expansion avoids two intermediate products per keyed bone. */
export function euler([x, y, z]: V): Q {
  const a = Math.sin(x / 2),
    b = Math.sin(y / 2),
    c = Math.sin(z / 2);
  const d = Math.cos(x / 2),
    e = Math.cos(y / 2),
    f = Math.cos(z / 2);
  return [
    a * e * f - d * b * c,
    d * b * f + a * e * c,
    d * e * c - a * b * f,
    d * e * f + a * b * c,
  ];
}

/** @param q - Unit XYZW rotation. @param near - Expected unwrapped XYZ angles.
 * @returns An equivalent local chart close to the authored rotation. Component
 * wrapping alone makes 2 + 2 radians appear negative and would clamp the
 * wrong side of a hinge. At gimbal lock keep the reference roll and recover
 * the remaining independent angle from the quaternion. */
export function localAngles([x, y, z, w]: Q, near: V): V {
  /** @param v - Principal angle. @param ref - Reference turn.
   * @returns Equivalent angle within half a turn of the reference. */
  const unwrap = (v: number, ref: number) =>
    v + 2 * Math.PI * Math.round((ref - v) / (2 * Math.PI));
  const sine = clamp(2 * (w * y - x * z), -1, 1);
  if (1 - Math.abs(sine) < 1e-12) {
    const sign = Math.sign(sine);
    const pitch = 2 * Math.atan2(x, w) + sign * near[2];
    return [unwrap(pitch, near[0]), unwrap((sign * Math.PI) / 2, near[1]), near[2]];
  }
  const pitch = Math.atan2(2 * (w * x + y * z), 1 - 2 * (x * x + y * y));
  const yaw = Math.asin(sine);
  const roll = Math.atan2(2 * (w * z + x * y), 1 - 2 * (y * y + z * z));
  const first: V = [unwrap(pitch, near[0]), unwrap(yaw, near[1]), unwrap(roll, near[2])];
  // The second valid chart allows the shoulder to turn beyond ±π/2.
  const second: V = [
    unwrap(pitch + Math.PI, near[0]),
    unwrap(Math.PI - yaw, near[1]),
    unwrap(roll + Math.PI, near[2]),
  ];
  return length(sub(first, near)) <= length(sub(second, near)) ? first : second;
}

/** @param a - Unit initial direction. @param b - Unit final direction.
 * @returns Shortest rotation, with reproducible half-turn at the antipode.
 * Since cos²(θ/2) = (1 + cosθ)/2, normalizing (a×b,1+a·b) halves the angle.
 * Near π use atan2 instead to retain the small remaining angle. */
export function arc(a: V, b: V): Q {
  const n = cross(a, b),
    w = 1 + dot(a, b);
  if (w < 1e-8) return axis(unit(n, tangent(a)), Math.atan2(length(n), w - 1));
  return normalize([n[0], n[1], n[2], w]);
}

/** @param a - Start quaternion. @param b - End quaternion. @param t - Unit weight.
 * @returns Constant-angular-speed interpolation along the shorter hemisphere.
 * The normalized chord is accurate to sub-microradians where sinθ is tiny. */
export function slerp(a: Q, b: Q, t: number): Q {
  if (t <= 0) return a;
  if (t >= 1) return b;
  const cos = a[0] * b[0] + a[1] * b[1] + a[2] * b[2] + a[3] * b[3];
  const angle = Math.abs(cos) > 0.999995 ? 0 : Math.acos(Math.abs(cos));
  const u = angle ? Math.sin(angle * (1 - t)) / Math.sin(angle) : 1 - t;
  const v = (cos < 0 ? -1 : 1) * (angle ? Math.sin(angle * t) / Math.sin(angle) : t);
  return normalize([
    u * a[0] + v * b[0],
    u * a[1] + v * b[1],
    u * a[2] + v * b[2],
    u * a[3] + v * b[3],
  ]);
}
