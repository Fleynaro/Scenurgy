import type { LocalId, Vec3 } from "@scenurgy/contracts";
import type { GeometryBatch, LocalPose, SurfaceRange } from "@scenurgy/asset-sdk";
import { local, type Stock } from "./settings";

/** Right-handed asset metres. A beam's local +Y follows its length. */
export type V = Vec3;
export const X: V = [1, 0, 0],
  Y: V = [0, 1, 0],
  Z: V = [0, 0, 1];
export const sides = [-1, 1] as const;
export const turn = 2 * Math.PI;
/** @param a - Starting point. @param b - Offset. @param k - Multiplier. */
export const plus = (a: V, b: V, k = 1): V => [a[0] + k * b[0], a[1] + k * b[1], a[2] + k * b[2]];
/** @param v - Vector. @param k - Scale. */
export const scale = (v: V, k: number): V => [v[0] * k, v[1] * k, v[2] * k];
/** @param a - First vector. @param b - Second vector. Orientation is right-handed. */
const cross = ([a, b, c]: V, [x, y, z]: V): V => [b * z - c * y, c * x - a * z, a * y - b * x];
/** @param v - Nonzero direction or area vector. Reject a singular frame
 * rather than generating NaN normals or silently replacing an axis. */
function normal(v: V): V {
  const length = Math.hypot(...v);
  if (!Number.isFinite(length) || length < 1e-12) throw RangeError("Collapsed stock frame");
  return scale(v, 1 / length);
}
/** @param x - Local width. @param y - Stock axis. @param z - Local thickness.
 * Convert their orthonormal matrix to a unit quaternion. Use the largest
 * diagonal when the trace is negative: dividing by w near a half-turn would
 * amplify round-off and make flipped braces produce invalid collision poses. */
function quaternion(x: V, y: V, z: V): LocalPose["rotation"] {
  const trace = x[0] + y[1] + z[2];
  if (trace > 0) {
    const q = 2 * Math.sqrt(trace + 1);
    return [(y[2] - z[1]) / q, (z[0] - x[2]) / q, (x[1] - y[0]) / q, q / 4];
  }
  if (x[0] > y[1] && x[0] > z[2]) {
    const q = 2 * Math.sqrt(1 + x[0] - y[1] - z[2]);
    return [q / 4, (y[0] + x[1]) / q, (z[0] + x[2]) / q, (y[2] - z[1]) / q];
  }
  if (y[1] > z[2]) {
    const q = 2 * Math.sqrt(1 + y[1] - x[0] - z[2]);
    return [(x[1] + y[0]) / q, q / 4, (z[1] + y[2]) / q, (z[0] - x[2]) / q];
  }
  const q = 2 * Math.sqrt(1 + z[2] - y[1] - x[0]);
  return [(z[0] + x[2]) / q, (z[1] + y[2]) / q, q / 4, (x[1] - y[0]) / q];
}
export type Detail = 0 | 1 | 2;
export interface Profile {
  /** Reference projected onto the cross-section as local +X. */ readonly across?: V;
  /** Use a turned elliptical section rather than dressed lumber. */ readonly round?: boolean;
  /** Full width and depth in metres at the far end, independently tapered. */ readonly end?: readonly [
    number,
    number,
  ];
  /** Greatest LOD index still displaying a detail. */ readonly last?: Detail;
  /** Override occupancy for liquids or decorative details. */ readonly solid?: boolean;
}
export interface Piece {
  /** Semantic occurrence. */ readonly id: LocalId;
  /** Swatch, not the role. */ readonly stock: Stock;
  /** Stock pose and conservative oriented box, metres. */ readonly pose: LocalPose;
  readonly size: V;
  /** Three unit basis columns. */ readonly x: V;
  readonly y: V;
  readonly z: V;
  /** Start and end centres. */ readonly a: V;
  readonly b: V;
  /** Half-widths at each end in the same orthogonal frame. */
  readonly base: readonly [number, number];
  readonly tip: readonly [number, number];
  /** Curvature, detail and solidity are independent. */
  readonly round: boolean;
  readonly last: Detail;
  readonly solid: boolean;
}
/** @param id - Stable local owner. @param stock - Surface.
 * @param a - Start. @param b - End. @param width - Full first diameter.
 * @param depth - Full other diameter. @param o - Cross-section options.
 * @returns Analytic section ready for either collision or display. */
export function piece(
  id: LocalId,
  stock: Stock,
  a: V,
  b: V,
  width: number,
  depth: number,
  o: Profile,
): Piece {
  const delta = plus(b, a, -1),
    y = normal(delta);
  const z = normal(cross(o.across ?? (Math.abs(y[0]) > 0.98 ? Y : X), y)),
    x = cross(y, z);
  const [w, d] = o.end ?? [width, depth],
    last = o.last ?? 2;
  if (!(Math.min(w, d, width, depth) > 0)) throw RangeError("Empty stock " + id);
  return {
    id,
    stock,
    x,
    y,
    z,
    a,
    b,
    base: [width / 2, depth / 2],
    tip: [w / 2, d / 2],
    pose: { position: plus(a, delta, 0.5), rotation: quaternion(x, y, z) },
    size: [Math.max(w, width), Math.hypot(...delta), Math.max(d, depth)],
    round: o.round ?? false,
    last,
    solid: o.solid ?? (last === 2 && stock !== "water"),
  };
}
/** @param p - Member. @param lod - Resident representation. @returns Exact
 * polygon size. Below 75 mm the smaller radial budget keeps densely laced racks below the standard lease. Both rings retain the four cardinal contacts. */
export const sectors = (p: Piece, lod: Detail) =>
  p.round && Math.max(p.size[0], p.size[2]) >= 0.075
    ? ([24, 12, 8] as const)[lod]
    : ([12, 8, 4] as const)[lod];
/** @param p - Piece. @param n - Segment count. @param i - Cyclic station.
 * @param top - True at the second end. Return a point on an ellipse or on a
 * rounded rectangular perimeter. A small common cutter radius gives wide
 * boards narrow arrises, and avoids closing a thin glass pane in the bevel. */
function point(p: Piece, n: number, i: number, top: boolean): V {
  const [w, d] = top ? p.tip : p.base;
  const q = Math.floor(i / (n / 4)) % 4;
  let u: number, v: number;
  if (p.round) {
    u = w * Math.cos((i * turn) / n);
    v = d * Math.sin((i * turn) / n);
  } else {
    const sx = q === 0 || q === 3 ? 1 : -1,
      sz = q < 2 ? 1 : -1;
    const r = n === 4 ? 0 : 0.17 * Math.min(...p.base, ...p.tip);
    const theta = n === 4 ? 0 : ((q + (i % (n / 4)) / (n / 4 - 1)) * turn) / 4;
    u = (w - r) * sx + r * Math.cos(theta);
    v = (d - r) * sz + r * Math.sin(theta);
  }
  return plus(plus(top ? p.b : p.a, p.x, u), p.z, v);
}
/** One swatch, one transfer batch. No buffers are retained by the provider. */
export class Draw {
  private readonly positions: number[] = [];
  private readonly normals: number[] = [];
  private readonly indices: number[] = [];
  private readonly surfaces: SurfaceRange[] = [];
  /** @param p - Point in asset space. @param n - Outward unit normal.
   * @returns Address in the current batch only. */
  private push(p: V, n: V) {
    this.positions.push(...p);
    this.normals.push(...n);
    return this.positions.length / 3 - 1;
  }
  /** @param p - Measured member. @param level - One requested LOD.
   * Triangles run along +Y then around +X towards +Z. Caps need their own
   * normals. A circular rod gets true radial gradients; planed boards keep
   * separate flat faces even where the same corners share positions. */
  add(p: Piece, level: Detail) {
    const start = this.indices.length,
      n = sectors(p, level);
    const lo = (i: number) => point(p, n, (i + n) % n, false),
      hi = (i: number) => point(p, n, (i + n) % n, true);
    const curved = (i: number) =>
      normal(cross(plus(hi(i), lo(i), -1), plus(lo(i + 1), lo(i - 1), -1)));
    for (let i = 0; i < n; i++) {
      const a = lo(i),
        b = hi(i),
        c = hi(i + 1),
        d = lo(i + 1);
      const flat = normal(cross(plus(b, a, -1), plus(d, a, -1)));
      const n0 = p.round ? curved(i) : flat,
        n1 = p.round ? curved(i + 1) : flat;
      const j = this.push(a, n0);
      this.push(b, n0);
      this.push(c, n1);
      this.push(d, n1);
      this.indices.push(j, j + 1, j + 2, j, j + 2, j + 3);
    }
    for (const top of [false, true]) {
      const axis = top ? p.y : scale(p.y, -1);
      const centre = this.push(top ? p.b : p.a, axis);
      for (let i = 0; i < n; i++) {
        const a = this.push(top ? hi(i) : lo(i), axis),
          b = centre + 1 + ((i + 1) % n);
        this.indices.push(centre, top ? b : a, top ? a : b);
      }
    }
    this.surfaces.push({ slot: p.id, firstIndex: start, indexCount: this.indices.length - start });
  }
  /** @param name - Batch key. Use small indices where all vertices fit. */
  finish(name: Stock): GeometryBatch {
    const Index = this.positions.length / 3 <= 65536 ? Uint16Array : Uint32Array;
    return {
      id: local("batch." + name),
      positions: Float32Array.from(this.positions),
      normals: Float32Array.from(this.normals),
      indices: Index.from(this.indices),
      surfaces: this.surfaces,
      mapping: { kind: "triplanar", metresPerUnit: 0.33 },
    };
  }
}
