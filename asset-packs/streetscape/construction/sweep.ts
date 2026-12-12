import type { GeometryBatch, SurfaceRange } from "@scenurgy/asset-sdk";
import { type LocalId } from "@scenurgy/contracts";
import { add, cross, local, mul, unit, type V, type Level } from "./frame";
import type { Stock } from "./surface";

/** A convex homothetic sweep. Independent section axes support shearing a
 * masonry course to meet a slope while leaving all piers vertical. */
export interface Sweep {
  /** Physical owner and slot. */ readonly id: LocalId;
  /** Start and end centres. */ readonly a: V;
  readonly b: V;
  /** Centre to edge axes in metres. X × Z points out of the starting cap. */ readonly x: V;
  readonly z: V;
  /** End/base radius ratio, strictly positive. */ readonly taper: number;
  /** Curved sides use smooth radial normals, milled ones keep hard edges. */ readonly round: boolean;
  /** Broad surfaces keep a closer approximation under rooted plant clusters. */ readonly broad: boolean;
  /** Thin fittings need fewer samples than body stock. */ readonly fine: boolean;
  /** Greatest level retaining visible geometry. */ readonly last: Level;
}
/** @param shape - Analytic section. @param level - Demand.
 * @returns Number of ring segments, also the input to the exact budget.
 * Rectangular stock uses a two-cut corner, one chamfer or a square edge.
 * Small floral profiles trade dense radial rings for many addressable blossoms. */
export const sides = (shape: Sweep, level: Level) =>
  shape.round && shape.fine
    ? ([8, 6, 4] as const)[level]
    : shape.round && shape.broad
      ? ([32, 16, 8] as const)[level]
      : shape.round
        ? ([16, 8, 4] as const)[level]
        : ([12, 8, 4] as const)[level];
/** @param shape - One logical member. @param level - Demand.
 * @returns Two wall triangles per sector and a centre fan per end; each
 * flat wall uses four separate vertices, a smooth loop shares its endpoints. */
export function cost(shape: Sweep, level: Level) {
  const n = sides(shape, level);
  return { triangles: 4 * n, vertices: (shape.round ? 4 : 6) * n + 2 };
}
/** @param s - A non-collapsed member. @param level - Requested fidelity.
 * @returns Cyclic list of offsets, starting near +X and turning toward +Z.
 * Mill a consistent radius from the narrower stock dimension. Small blocks
 * retain flat faces because the fillet never consumes a full half-width. */
function section(s: Sweep, level: Level): V[] {
  const n = sides(s, level);
  const combine = (x: number, z: number) => add(mul(s.x, x), s.z, z);
  if (s.round)
    return Array.from({ length: n }, (_, i) =>
      combine(Math.cos((i * 2 * Math.PI) / n), Math.sin((i * 2 * Math.PI) / n)),
    );
  const rx = Math.hypot(...s.x),
    rz = Math.hypot(...s.z);
  const cut = 0.16 * Math.min(rx, rz);
  const ring: V[] = [];
  for (let i = 0; i < 4; i++) {
    const sx = i === 0 || i === 3 ? 1 : -1,
      sz = i < 2 ? 1 : -1;
    if (level === 2) {
      ring.push(combine(sx, sz));
      continue;
    }
    const cuts = n / 4 - 1;
    for (let j = 0; j <= cuts; j++) {
      const angle = ((i + j / cuts) * Math.PI) / 2;
      ring.push(
        combine(sx + ((Math.cos(angle) - sx) * cut) / rx, sz + ((Math.sin(angle) - sz) * cut) / rz),
      );
    }
  }
  return ring;
}

/** One transient material batch. Merging GPU buffers never merges pick owners. */
export class SweepBatch {
  private readonly positions: number[] = [];
  private readonly normals: number[] = [];
  private readonly indices: number[] = [];
  private readonly ranges: SurfaceRange[] = [];
  /** @param p - Asset-local vertex. @param normal - Outward unit vector. @returns Offset before append. */
  private vertex(p: V, normal: V) {
    const index = this.positions.length / 3;
    this.positions.push(...p);
    this.normals.push(...normal);
    return index;
  }
  /** @param s - Leaf, one surface owner. @param level - Requested fidelity.
   * For CCW side faces use axial × circumferential. With tapered posts the
   * secant depends on local radius. The tangent at a sampled ellipse station
   * is parallel to the chord between its two neighbours; use that chord for
   * smooth lighting even on an eccentric section. Flat cuts retain hard edges. */
  append(s: Sweep, level: Level) {
    const firstIndex = this.indices.length,
      ring = section(s, level),
      n = ring.length;
    const at = (i: number) => {
      const d = ring[(i + n) % n];
      if (!d) throw Error("Invalid street station");
      return d;
    };
    const low = (i: number) => add(s.a, at(i)),
      high = (i: number) => add(s.b, at(i), s.taper);
    const start = this.positions.length / 3;
    for (let i = 0; i < n; i++) {
      const tangent = add(at(i + 1), at(s.round ? i - 1 : i), -1);
      const normal = unit(cross(add(high(i), low(i), -1), tangent));
      const a = this.vertex(low(i), normal),
        b = this.vertex(high(i), normal);
      if (s.round) {
        const next = start + 2 * ((i + 1) % n);
        this.indices.push(a, b, next + 1, a, next + 1, next);
      } else {
        const c = this.vertex(high(i + 1), normal),
          d = this.vertex(low(i + 1), normal);
        this.indices.push(a, b, c, a, c, d);
      }
    }
    // Duplicate the two rings so the flat ends cannot smear radial normals.
    // For sloping ground a cap normal is generally *not* parallel to the axis.
    const base = unit(cross(s.x, s.z));
    for (const top of [false, true]) {
      const normal = top ? mul(base, -1) : base;
      const centre = this.vertex(top ? s.b : s.a, normal);
      for (let i = 0; i < n; i++) {
        const a = this.vertex(top ? high(i) : low(i), normal);
        const b = centre + 1 + ((i + 1) % n);
        this.indices.push(centre, top ? b : a, top ? a : b);
      }
    }
    this.ranges.push({ slot: s.id, firstIndex, indexCount: this.indices.length - firstIndex });
  }
  /** @param stock - Batch key. @returns Owned transfer buffers, no shared cache
   * views. Use 16-bit indices while the largest valid local address fits. */
  seal(stock: Stock): GeometryBatch {
    const Index = this.positions.length / 3 <= 65536 ? Uint16Array : Uint32Array;
    return {
      id: local("draw." + stock),
      positions: Float32Array.from(this.positions),
      normals: Float32Array.from(this.normals),
      indices: Index.from(this.indices),
      mapping: { kind: "triplanar", metresPerUnit: 0.32 },
      surfaces: this.ranges,
    };
  }
}
