/** Minimal right-handed XYZW operations. All rotation products apply the right operand first. */
export type XYZ = readonly [number, number, number];
export type XYZW = readonly [number, number, number, number];
export const zero: XYZ = [0, 0, 0];
export const identity: XYZW = [0, 0, 0, 1];

export function unit(q: XYZW): XYZW {
  const d = Math.hypot(...q);
  if (d < 1e-8 || !Number.isFinite(d)) throw new RangeError("Invalid quaternion");
  return [q[0] / d, q[1] / d, q[2] / d, q[3] / d];
}

export function inverse(q: XYZW): XYZW {
  return [-q[0], -q[1], -q[2], q[3]];
}

export function mul([a, b, c, d]: XYZW, [x, y, z, w]: XYZW): XYZW {
  return [
    d * x + a * w + b * z - c * y,
    d * y - a * z + b * w + c * x,
    d * z + a * y - b * x + c * w,
    d * w - a * x - b * y - c * z,
  ];
}

export function minus(a: XYZ, b: XYZ): XYZ {
  return [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
}

export function direction(a: XYZ): XYZ {
  const l = Math.hypot(...a);
  if (!(l > 1e-7)) throw new RangeError("Coincident motion pivots");
  return [a[0] / l, a[1] / l, a[2] / l];
}

function cross([a, b, c]: XYZ, [x, y, z]: XYZ): XYZ {
  return [b * z - c * y, c * x - a * z, a * y - b * x];
}

export function arc(a: XYZ, b: XYZ): XYZW {
  const v = direction(a),
    w = direction(b);
  const dot = v[0] * w[0] + v[1] * w[1] + v[2] * w[2];
  if (dot < -0.999999) {
    const [x, y, z] = direction(cross(v, Math.abs(v[0]) > 0.75 ? [0, 1, 0] : [1, 0, 0]));
    return [x, y, z, 0];
  }
  const [x, y, z] = cross(v, w);
  return unit([x, y, z, 1 + dot]);
}

export function yaw(angle: number): XYZW {
  return [0, Math.sin(angle * 0.5), 0, Math.cos(angle * 0.5)];
}

export function rotate(q: XYZW, v: XYZ): XYZ {
  const [x, y, z] = mul(mul(q, [...v, 0]), inverse(q));
  return [x, y, z];
}

export function slerp(a: XYZW, b: XYZW, t: number): XYZW {
  let dot = a[0] * b[0] + a[1] * b[1] + a[2] * b[2] + a[3] * b[3];
  if (dot < 0) {
    b = [-b[0], -b[1], -b[2], -b[3]];
    dot = -dot;
  }
  const theta = Math.acos(Math.min(1, dot));
  const sin = Math.sin(theta);
  const p = sin < 1e-5 ? 1 - t : Math.sin((1 - t) * theta) / sin;
  const q = sin < 1e-5 ? t : Math.sin(t * theta) / sin;
  return unit([p * a[0] + q * b[0], p * a[1] + q * b[1], p * a[2] + q * b[2], p * a[3] + q * b[3]]);
}
