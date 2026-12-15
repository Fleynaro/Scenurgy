import type {
  GalleryGeometryQuality as Tier,
  GeometryBatch,
  SurfaceRange,
} from "@scenurgy/asset-sdk";
import { type LocalId } from "@scenurgy/contracts";
import { add, cross, local, mul, unit, type V, type Level } from "./frame";
import type { Stock } from "./surface";
import { pressing, type Station } from "./profile";

/** A convex homothetic sweep. Independent section axes support shearing a
 * masonry course to meet a slope while leaving all piers vertical. */
export interface Sweep {
  /** Exact clockwise convex blank around the cap origin, XY in [-1,1].
   * Regulatory shapes must not round into one another with distance. */
  readonly outline?: readonly (readonly [number, number])[];
  /** Structural finish policy, never parsed from id. */ readonly role: string;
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
 * @param tier - Sampling budget for an isolated close-up.
 * @returns Number of ring segments, also the input to the exact budget.
 * Rectangular stock uses a two-cut corner, one chamfer or a square edge.
 * Small floral profiles trade dense radial rings for many addressable blossoms. */
export function sides(shape: Sweep, level: Level, tier: Tier = "standard") {
  if (level === 0 && tier !== "standard") {
    // Reserve more samples for elliptical outlines, not for every blade
    // of grass or marking. Multiples of four preserve all axis extrema.
    const budget = {
      eco: { fine: 6, broad: 20, round: 12, box: 8 },
      high: { fine: 8, broad: 48, round: 24, box: 16 },
      ultra: { fine: 10, broad: 72, round: 40, box: 24 },
    }[tier];
    if (!shape.round) return budget.box;
    return shape.fine ? budget.fine : shape.broad ? budget.broad : budget.round;
  }
  return shape.round && shape.fine
    ? ([8, 6, 4] as const)[level]
    : shape.round && shape.broad
      ? ([32, 16, 8] as const)[level]
      : shape.round
        ? ([16, 8, 4] as const)[level]
        : ([12, 8, 4] as const)[level];
}
/** @param shape - One logical member. @param level - Demand.
 * @param tier - Only the Gallery can admit a nonstandard close-up.
 * @returns Exact costs; one end fan per cap, two triangles per wall band
 * and sector. Close milled corners have analytic normals at the tangencies. */
export function cost(shape: Sweep, level: Level, tier: Tier = "standard") {
  if (shape.outline) {
    const n = shape.outline.length;
    return { triangles: 4 * n, vertices: 6 * n + 2, profile: undefined, smooth: false, n };
  }
  const n = sides(shape, level, tier);
  const profile = level === 0 ? pressing(shape, tier) : undefined;
  const bands = (profile?.length ?? 2) - 1;
  const smooth = shape.round || n > 12;
  return {
    triangles: 2 * (bands + 1) * n,
    vertices: ((smooth ? 2 : 4) * bands + 2) * n + 2,
    profile,
    smooth,
    n,
  };
}
/** @param s - A non-collapsed member. @param level - Requested fidelity.
 * @param n - Exact admitted ring size.
 * @returns Cyclic list of offsets, starting near +X and turning toward +Z.
 * Mill a consistent radius from the narrower stock dimension. Small blocks
 * retain flat faces because the fillet never consumes a full half-width. */
function section(s: Sweep, level: Level, n: number): V[] {
  const combine = (x: number, z: number) => add(mul(s.x, x), s.z, z);
  if (s.outline) return s.outline.map(([x, y]) => combine(x, -y));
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
   * @param tier - Optional near-only inspection sample budget.
   * For CCW side faces use axial × circumferential. With tapered posts the
   * secant depends on local radius. The tangent at a sampled ellipse station
   * is parallel to the chord between its two neighbours; use that chord for
   * smooth lighting even on an eccentric section. Flat cuts retain hard edges. */
  append(s: Sweep, level: Level, tier: Tier = "standard") {
    const firstIndex = this.indices.length,
      { n, profile, smooth } = cost(s, level, tier),
      ring = section(s, level, n);
    const at = (i: number) => {
      const d = ring[(i + n) % n];
      if (!d) throw Error("Invalid street station");
      return d;
    };
    const axis = add(s.b, s.a, -1);
    const tangent = (i: number) => {
      if (s.round || !smooth) return add(at(i + 1), at(s.round ? i - 1 : i), -1);
      // Curved corner of a milled piece. Use the derivative of the same
      // arc used in section(), not the chord across a long straight side.
      const k = n / 4,
        angle = ((Math.floor(i / k) + (i % k) / (k - 1)) * Math.PI) / 2;
      return add(mul(unit(s.x), -Math.sin(angle)), unit(s.z), Math.cos(angle));
    };
    const ringAt = ([t, r]: Station) => {
      const centre = t === 0 ? s.a : t === 1 ? s.b : add(s.a, axis, t);
      return (i: number) => add(centre, at(i), r);
    };
    const startStation: Station = profile?.[0] ?? [0, 1];
    const low = ringAt(startStation);
    let high = low,
      current = startStation;
    for (let j = 1; j < (profile?.length ?? 2); j++) {
      const next: Station = profile?.[j] ?? [1, s.taper];
      const bottom = high;
      high = ringAt(next);
      const start = this.positions.length / 3;
      for (let i = 0; i < n; i++) {
        const along = add(high(i), bottom(i), -1),
          around = tangent(i);
        const perpendicular = (station: Station) =>
          unit(cross(station[2] === undefined ? along : add(axis, at(i), station[2]), around));
        const normal = perpendicular(current);
        const a = this.vertex(bottom(i), normal),
          b = this.vertex(
            high(i),
            current[2] === undefined && next[2] === undefined ? normal : perpendicular(next),
          );
        if (smooth) {
          const after = start + 2 * ((i + 1) % n);
          this.indices.push(a, b, after + 1, a, after + 1, after);
        } else {
          const c = this.vertex(high(i + 1), normal),
            d = this.vertex(bottom(i + 1), normal);
          this.indices.push(a, b, c, a, c, d);
        }
      }
      current = next;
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
