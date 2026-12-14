import type { Vec2, Vec3 } from "@scenurgy/contracts";
import type { Door, Finish, Profile } from "./spec";

/** XZ is the plan plane. World points always put the floor coordinate in Y. */
export interface Volume {
  readonly id: string;
  readonly shape: "box" | "round";
  readonly width: number;
  readonly depth: number;
  readonly height: number;
  readonly finish: Finish;
}
export interface Aperture {
  /** Nominal inner horizontal span in metres. */ readonly width: number;
  /** Finished floor to soffit, metres. */ readonly height: number;
  readonly profile: Profile;
}
export interface Socket extends Aperture {
  /** Outward bearing in radians from +X towards +Z. */ readonly yaw: number;
  /** World floor centre, shared with the sweep. */ readonly at: Vec3;
  /** ID of the unique owning edge. */ readonly via: string;
}
export interface Cell extends Volume {
  readonly at: Vec3;
  readonly ports: readonly Socket[];
  /** Convex, counter-clockwise in XZ; every socket lies in one complete edge. */
  readonly outline: readonly Vec2[];
}
export interface Run {
  readonly id: string;
  readonly from: string;
  readonly to: string;
  readonly a: Socket;
  readonly b: Socket;
  /** Change in heading, radians. */ readonly turn: number;
  /** Horizontal arc length, metres. */ readonly length: number;
  /** Zero for flat or ramp. */ readonly steps: number;
  readonly finish: Finish;
  readonly door: Door;
  readonly open: boolean;
}
export const tau = Math.PI * 2,
  epsilon = 1e-6;
/** @param p - Source. @param yaw - Horizontal heading. @param s - Forward m.
 * @param u - Transverse m, positive toward increasing yaw. @param dy - Rise m.
 * @returns The world position without a mutable renderer transform. */
export function offset(p: Vec3, yaw: number, s: number, u = 0, dy = 0): Vec3 {
  const c = Math.cos(yaw),
    d = Math.sin(yaw);
  return [p[0] + s * c - u * d, p[1] + dy, p[2] + s * d + u * c];
}
/** @param p - Centreline origin. @param yaw - Departure in radians. @param turn -
 * Total signed bend in radians. @param length - Horizontal run. @param rise -
 * Total Y change. @param t - Arc fraction. @returns Sample of the analytic
 * circular path. A half-angle sinc handles both signs and straight lines;
 * subtracting two radius vectors would lose precision near zero curvature. */
export function point(p: Vec3, yaw: number, turn: number, length: number, rise: number, t: number) {
  const half = (turn * t) / 2;
  return offset(p, yaw + half, t * length * (half === 0 ? 1 : Math.sin(half) / half), 0, rise * t);
}
/** @param run - Verified directed passage. @param t - Fraction from source
 * to target. @returns Exact endpoints shared even on bends and stairs. */
export function station(run: Run, t: number) {
  const { a, b, turn, length } = run;
  return {
    at: t === 1 ? b.at : point(a.at, a.yaw, turn, length, b.at[1] - a.at[1], t),
    yaw: a.yaw + turn * t,
  };
}
/** @param room - Axis-aligned inner size. @param yaw - Port normal.
 * @param width - Finished width. @returns Furthest plane that still leaves
 * 20 cm on each side for the jamb. A circular wall uses the chord apothem.
 * On a box, clipping an oblique corner creates a genuine planar mouth:
 * both ends must independently satisfy the X and Z slab inequalities. */
export function seat(room: Volume, yaw: number, width: number) {
  const x = Math.abs(Math.cos(yaw)),
    z = Math.abs(Math.sin(yaw)),
    half = width / 2 + 0.2;
  if (room.shape === "round") return Math.sqrt((room.width / 2) ** 2 - half ** 2);
  if (half * z > room.width / 2 || half * x > room.depth / 2) return NaN;
  return Math.min(
    x < epsilon ? Infinity : (room.width / 2 - z * half) / x,
    z < epsilon ? Infinity : (room.depth / 2 - x * half) / z,
  );
}
/** @param at - World floor centre. @param volume - Dimensions. @param ports -
 * All provisional sockets. @returns Convex clipped room or no legal placement.
 * Use a circumscribed 48-gon for round walls; clipping an inscribed one
 * could move an intended portal corner a few centimetres inside its opening. */
export function cell(at: Vec3, volume: Volume, ports: readonly Socket[]): Cell | undefined {
  const a = volume.width / 2,
    b = volume.depth / 2;
  let poly: Vec2[] =
    volume.shape === "box"
      ? [
          [-a, -b],
          [a, -b],
          [a, b],
          [-a, b],
        ]
      : Array.from({ length: 48 }, (_, i) => {
          const theta = (i * tau) / 48,
            r = a / Math.cos(tau / 96);
          return [r * Math.cos(theta), r * Math.sin(theta)];
        });
  for (const port of ports) {
    const c = Math.cos(port.yaw),
      s = Math.sin(port.yaw);
    const distance = seat(volume, port.yaw, port.width);
    if (!Number.isFinite(distance) || distance < 1 || volume.height < port.height + 0.23) return;
    const clip: Vec2[] = [];
    for (const [i, p] of poly.entries()) {
      const q = poly[(i + 1) % poly.length];
      if (!q) return;
      const dp = p[0] * c + p[1] * s - distance,
        dq = q[0] * c + q[1] * s - distance;
      if (dp <= epsilon) clip.push(p);
      if ((dp > epsilon && dq < -epsilon) || (dq > epsilon && dp < -epsilon)) {
        const t = dp / (dp - dq);
        clip.push([p[0] + t * (q[0] - p[0]), p[1] + t * (q[1] - p[1])]);
      }
    }
    poly = clip;
  }
  if (poly.length < 3) return;
  const outline = poly.map(([x, z]): Vec2 => [at[0] + x, at[2] + z]);
  // A later cut must not amputate an earlier socket. One edge owns one mouth:
  // having the same outward normal twice would put two identical door axes there.
  const used = new Set<number>();
  for (const port of ports) {
    const i = outline.findIndex((p, i) => {
      const q = outline[(i + 1) % outline.length];
      if (!q) return false;
      const c = Math.cos(port.yaw),
        s = Math.sin(port.yaw);
      const x = p[0] - port.at[0],
        z = p[1] - port.at[2],
        X = q[0] - port.at[0],
        Z = q[1] - port.at[2];
      return (
        Math.abs(c * x + s * z) < epsilon &&
        Math.abs(c * X + s * Z) < epsilon &&
        -s * x + c * z <= -0.5 * port.width - 0.15 &&
        -s * X + c * Z >= 0.5 * port.width + 0.15
      );
    });
    if (i < 0 || used.has(i)) return;
    used.add(i);
  }
  return { ...volume, at, ports, outline };
}

export interface Slice {
  readonly min: number;
  readonly max: number;
  readonly poly: readonly Vec2[];
}
/** @param c - Fitted room. @returns Full height convex slab. */
export function slab(c: Cell): Slice {
  return { min: c.at[1], max: c.at[1] + c.height, poly: c.outline };
}
/** @param run - Passage with fitted sockets. @returns Exactly the strips
 * later used for shell construction; curved volumes are never one large
 * bounding rectangle. Riser limits keep the inner tread usable. */
export function slices(run: Run): Slice[] {
  const n = divisions(run),
    result: Slice[] = [];
  for (let i = 0; i < n; i++) {
    const t = i / n,
      u = (i + 1) / n,
      a = station(run, t),
      b = station(run, u);
    const w = (r: number) => 0.5 * (run.a.width * (1 - r) + run.b.width * r);
    const side = (p: typeof a, r: number): Vec2 => [
      p.at[0] - Math.sin(p.yaw) * r,
      p.at[2] + Math.cos(p.yaw) * r,
    ];
    result.push({
      min: Math.min(a.at[1], b.at[1]),
      max: Math.max(a.at[1], b.at[1]) + Math.max(run.a.height, run.b.height),
      poly: [side(a, -w(t)), side(b, -w(u)), side(b, w(u)), side(a, w(t))],
    });
  }
  return result;
}
/** @param run - Approved dimensions. @returns Tessellation used at every LOD
 * for shared seams. 7.5° maximum bend between consecutive normals; each
 * riser owns one tread. Straight bays inherit the resolved panel pitch. */
export function divisions(run: Run) {
  return (
    run.steps ||
    Math.max(1, Math.ceil(Math.abs(run.turn) / (tau / 48)), Math.ceil(run.length / run.finish.bay))
  );
}
/** @param a - First slab. @param b - Second slab. @returns Positive-volume
 * interior overlap by the separating-axis theorem, not mere contact.
 * Translation-independent epsilon is in metres after normalization. */
export function conflict(a: Slice, b: Slice) {
  if (a.max <= b.min + epsilon || b.max <= a.min + epsilon) return false;
  for (const polygon of [a.poly, b.poly])
    for (const [i, p] of polygon.entries()) {
      const q = polygon[(i + 1) % polygon.length];
      if (!q) continue;
      const u = p[1] - q[1],
        v = q[0] - p[0],
        length = Math.hypot(u, v);
      if (length < epsilon) continue;
      const project = (shape: Slice) => {
        let lo = Infinity,
          hi = -Infinity;
        for (const [x, z] of shape.poly) {
          const d = u * x + v * z;
          lo = Math.min(lo, d);
          hi = Math.max(hi, d);
        }
        return [lo, hi] as const;
      };
      const [l, h] = project(a),
        [L, H] = project(b);
      if (h <= L + epsilon * length || H <= l + epsilon * length) return false;
    }
  return true;
}
