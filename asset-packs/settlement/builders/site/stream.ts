import type { OpticalSurface } from "@scenurgy/asset-sdk";
import { itemKey } from "../../site/lattice";
/** World metres, in right-handed X/Y-up/Z space. */
export type SitePoint = readonly [number, number, number];
/** The same physical finish may carry many vertex tints in one native draw. */
export type SiteMaterial =
  | "earth"
  | "stone"
  | "wood"
  | "roof"
  | "leaf"
  | "cloth"
  | "metal"
  | "glass"
  | "water"
  | "light";
export type SiteDetail = "near" | "far";
/** All colours used by stock recipes are sRGB integer swatches. */
export type Swatch = number;

/** Half-open run in the final draw stream, after material batching. Landscape
 * has no semantic entity owner. Its actual surface remains independently pickable. */
export interface SitePartRange {
  readonly owner: string | null;
  readonly part: string;
  readonly firstFace: number;
  readonly faceCount: number;
}
export interface SiteBatch {
  readonly material: SiteMaterial;
  readonly positions: Float32Array;
  readonly normals: Float32Array;
  readonly colors: Float32Array;
  readonly indices: Uint16Array | Uint32Array;
  readonly parts: readonly SitePartRange[];
}
export interface SiteBounds {
  readonly min: SitePoint;
  readonly max: SitePoint;
}
/** Optional deterministic window in the provider's polygon generation order. */
export interface MeshPage {
  readonly firstSurface: number;
  readonly maxBytes: number;
  /** Prove all positions finite while already building measured extents. */
  readonly finitePositions?: true;
}
export interface SiteGeometry {
  /** If present, resume this same row at this polygon index to complete the geometry. */
  readonly nextSurface?: number;
  readonly batches: readonly SiteBatch[];
  readonly bounds: SiteBounds;
  readonly owners: readonly { readonly id: string; readonly bounds: SiteBounds }[];
  readonly detail: SiteDetail;
  readonly coverage: {
    readonly size: number;
    readonly cellSize: number;
    readonly firstRow: number;
    readonly endRow: number;
  };
}

type MutablePoint = [number, number, number];
export class Extent implements SiteBounds {
  readonly min: MutablePoint = [Infinity, Infinity, Infinity];
  readonly max: MutablePoint = [-Infinity, -Infinity, -Infinity];
  /** Include one actual emitted vertex. @param p - World point, in metres. */
  add(p: SitePoint): void {
    // Each emitted corner updates the global, owner and sometimes a second
    // independent stock extent. Keep full-precision bounds and the same strict
    // comparisons (including signed zero), without an iterable per axis.
    const min = this.min,
      max = this.max,
      x = p[0],
      y = p[1],
      z = p[2];
    if (x < min[0]) min[0] = x;
    if (x > max[0]) max[0] = x;
    if (y < min[1]) min[1] = y;
    if (y > max[1]) max[1] = y;
    if (z < min[2]) min[2] = z;
    if (z > max[2]) max[2] = z;
  }
}
interface Stream {
  xyz: number[];
  normals: number[];
  colors: number[];
  indices: number[];
  parts: { owner: string | null; part: string; firstFace: number; faceCount: number }[];
}
const linear = Array.from({ length: 256 }, (_, v) => {
  const s = v / 255;
  return s <= 0.04045 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
});

/** Interpolate swatches in encoded colour space. @param a - At zero. @param b - At one.
 * @param t - Fraction. @returns Packed sRGB. */
export function mix(a: Swatch, b: Swatch, t: number): Swatch {
  const k = Math.min(1, Math.max(0, t));
  const ch = (n: number) => Math.round(((a >> n) & 255) * (1 - k) + ((b >> n) & 255) * k);
  return (ch(16) << 16) | (ch(8) << 8) | ch(0);
}

/** A keyed numerical variation within an already seeded recipe. @param seed - World or part key.
 * @param x - Integer coordinate or element index. @param z - Independent ordinal. @returns [0,1). */
export function noise(seed: number, x: number, z: number): number {
  let h = Math.imul(seed ^ Math.imul(x, 0x27d4eb2d) ^ Math.imul(z, 0x165667b1), 0x85ebca6b);
  h = Math.imul(h ^ (h >>> 13), 0xc2b2ae35);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}
/** @param id - Stable provider instance identity. @param seed - Site variation.
 * @returns Independent subseed unaffected by insertion order of neighbouring assets. */
export function stockSeed(id: string, seed: number): number {
  return itemKey(id, seed) >>> 0;
}

/** Build bounded, transferable draw streams in a worker. No engine classes are retained. */
export class SiteMesh {
  private readonly streams = new Map<SiteMaterial, Stream>();
  private readonly whole = new Extent();
  private readonly owned = new Map<string, Extent>();
  private next = 0;
  private bytes = 0;
  private resume: number | undefined;
  constructor(
    readonly detail: SiteDetail,
    private readonly page?: MeshPage,
  ) {
    if (
      page &&
      (!Number.isSafeInteger(page.firstSurface) ||
        page.firstSurface < 0 ||
        !Number.isSafeInteger(page.maxBytes) ||
        page.maxBytes < 4096)
    )
      throw RangeError("Invalid geometry page allowance");
  }
  /** @returns Whether the exact first unwritten surface has been recorded.
   * A following owner cannot contribute to this lease. The next lease still
   * starts at that stable ordinal, independent of the skipped constructors. */
  get full(): boolean {
    return this.resume !== undefined;
  }

  /** Emit one planar convex polygon using outward CCW winding. A per-vertex normal is
   * intentionally flat so edges and roof facets retain their profiles at review distance.
   * @param owner - Semantic instance or null for surveyed landscape. @param part - Stable feature.
   * @param material - Shared PBR recipe. @param tint - Base sRGB swatch.
   * @param points - World-space loop. Triangles use a local fan. @param shading - Optional continuous field normals. @param tints - Optional per-corner terrain colours. */
  face(
    owner: string | null,
    part: string,
    material: SiteMaterial,
    tint: Swatch,
    points: readonly SitePoint[],
    shading?: readonly SitePoint[],
    tints?: readonly number[],
  ): void {
    this.append(owner, part, material, tint, points, shading, tints);
  }

  /** @param owner - Semantic placement or null for surveyed land.
   * @param part - One stable local feature. @param material - Shared PBR finish.
   * @param points - World-space corners in order of first use.
   * @param shading - Unit lighting normals, one per corner.
   * @param tints - Encoded sRGB, one per corner. @param triangles - Local indices.
   * Append a small indivisible addressed patch, not a tessellated polygon.
   * A leaf cluster can use the same shaded tip repeatedly. Expanding every
   * facet separately multiplies transfer cost, not visual fidelity. The patch
   * stays below a 4 KiB minimum page even with worst case 32-bit indices.
   * Every position contributes to the measured bounds and must be referenced. */
  indexed(
    owner: string | null,
    part: string,
    material: SiteMaterial,
    points: readonly SitePoint[],
    shading: readonly SitePoint[],
    tints: readonly number[],
    triangles: readonly number[],
  ): void {
    const n = points.length;
    if (
      n < 3 ||
      n > 32 ||
      shading.length !== n ||
      tints.length !== n ||
      !triangles.length ||
      triangles.length > 180 ||
      triangles.length % 3
    )
      throw Error("Invalid indexed surface");
    let first = 0;
    for (const i of triangles) {
      if (!Number.isSafeInteger(i) || i < 0 || i >= n || i > first)
        throw Error("Invalid patch corner order");
      if (i === first) ++first;
    }
    if (first !== n) throw Error("Unmeasured indexed corner");
    // append checks the first triangle (the same as a legacy polygon).
    // Neither that test nor a finite AABB can reveal a collapsed interior
    // facet in an arbitrary patch, so check the remaining faces too.
    for (let i = 3; i < triangles.length; i += 3) {
      const a = points[Number(triangles[i])],
        b = points[Number(triangles[i + 1])],
        c = points[Number(triangles[i + 2])];
      if (!a || !b || !c) throw Error("Missing indexed corner");
      const u = b[0] - a[0],
        v = b[1] - a[1],
        w = b[2] - a[2];
      const x = c[0] - a[0],
        y = c[1] - a[1],
        z = c[2] - a[2];
      const area = (v * z - w * y) ** 2 + (w * x - u * z) ** 2 + (u * y - v * x) ** 2;
      if (!Number.isFinite(area) || area <= 1e-18)
        throw Error("Degenerate indexed surface " + part);
    }
    this.append(owner, part, material, 0, points, shading, tints, triangles);
  }

  /** @param owner - Placement. @param part - Logical slot.
   * @param material - Batch key. @param tint - Fallback swatch.
   * @param points - World positions. @param shading - Optional smooth normals.
   * @param tints - Optional per-vertex paint. @param triangles - Optional explicit
   * addressed topology, otherwise the unchanged convex fan. A rejected patch
   * never partially contributes to a page, an owner, or its measured bounds. */
  private append(
    owner: string | null,
    part: string,
    material: SiteMaterial,
    tint: Swatch,
    points: readonly SitePoint[],
    shading?: readonly SitePoint[],
    tints?: readonly number[],
    triangles?: readonly number[],
  ) {
    const count = triangles ? triangles.length / 3 : points.length - 2;
    let s = this.streams.get(material);
    const parts = s?.parts;
    const last = parts?.[parts.length - 1];
    const continued = last !== undefined && last.owner === owner && last.part === part;
    if (this.page) {
      const index = this.next++;
      if (index < this.page.firstSurface || this.resume !== undefined) return;
      // Charge possible 32-bit indices even when the finished draw fits 16-bit.
      const charge =
        points.length * 40 +
        count * 12 +
        (continued ? 0 : 80 + part.length * 2 + (owner?.length ?? 0) * 2);
      if (this.bytes + charge > this.page.maxBytes) {
        this.resume = index;
        return;
      }
      this.bytes += charge;
    }
    const [a, b, c] = points;
    if (!a || !b || !c) throw new Error("A surface needs three vertices");
    const ux = b[0] - a[0],
      uy = b[1] - a[1],
      uz = b[2] - a[2],
      vx = c[0] - a[0],
      vy = c[1] - a[1],
      vz = c[2] - a[2];
    const nx = uy * vz - uz * vy,
      ny = uz * vx - ux * vz,
      nz = ux * vy - uy * vx,
      len = Math.hypot(nx, ny, nz);
    if (!(len > 1e-9)) throw new Error("Degenerate site surface " + part);
    if (!s) {
      s = { xyz: [], normals: [], colors: [], indices: [], parts: [] };
      this.streams.set(material, s);
    }
    let extent = owner === null ? undefined : this.owned.get(owner);
    if (owner !== null && !extent) {
      extent = new Extent();
      this.owned.set(owner, extent);
    }
    const red = linear[(tint >>> 16) & 255] ?? 0,
      green = linear[(tint >>> 8) & 255] ?? 0,
      blue = linear[tint & 255] ?? 0;
    const base = s.xyz.length / 3,
      first = s.indices.length / 3,
      finite = this.page?.finitePositions,
      flatX = nx / len,
      flatY = ny / len,
      flatZ = nz / len;
    // An indexed traversal avoids one entries tuple and variable-arity
    // spread calls per corner. Geometry remains rounded only on output.
    for (let i = 0; i < points.length; i++) {
      const p = points[i];
      if (!p) throw Error("Missing site surface corner");
      const x = p[0],
        y = p[1],
        z = p[2];
      // Extrema alone cannot reveal a NaN: both comparisons with it are
      // false. A checked source must reject it before appending that vertex.
      if (finite && (!Number.isFinite(x) || !Number.isFinite(y) || !Number.isFinite(z)))
        throw Error("Nonfinite measured site corner");
      s.xyz.push(x, y, z);
      const n = shading?.[i];
      if (n) s.normals.push(n[0], n[1], n[2]);
      else s.normals.push(flatX, flatY, flatZ);
      const tint = tints?.[i];
      if (tint !== undefined)
        s.colors.push(
          linear[(tint >>> 16) & 255] ?? 0,
          linear[(tint >>> 8) & 255] ?? 0,
          linear[tint & 255] ?? 0,
          1,
        );
      else s.colors.push(red, green, blue, 1);
      this.whole.add(p);
      extent?.add(p);
    }
    if (triangles) {
      for (const k of triangles) s.indices.push(base + k);
    } else for (let i = 2; i < points.length; i++) s.indices.push(base, base + i - 1, base + i);
    if (continued) last.faceCount += count;
    else s.parts.push({ owner, part, firstFace: first, faceCount: count });
  }
  /** Keep empty/invalid continuations distinct from a legitimate band split. */
  private requireOutput(): void {
    if (!this.streams.size) throw RangeError("Geometry page starts outside emitted stock");
  }
  /**
   * @param coverage - Exact half-open row band. @returns A complete band,
   * one packed row with its surface cursor, or a zero-transfer split.
   */
  finishRowPage(coverage: SiteGeometry["coverage"]): SiteGeometry | "split" {
    if (!this.full || coverage.endRow - coverage.firstRow <= 1) return this.finish(coverage);
    this.requireOutput();
    // A clipped multi-row prefix never crosses the worker boundary. Each
    // written face already paid 40 bytes per vertex, worst-case 32-bit
    // indices and a conservative part header in face(). Packing again can
    // neither increase that charge nor make this band complete.
    return "split";
  }
  /** @param coverage - Measured row bounds.
   * @returns Independent transferable buffers and extents derived from these exact vertices. */
  finish(coverage: SiteGeometry["coverage"]): SiteGeometry {
    this.requireOutput();
    return {
      ...(this.resume === undefined ? {} : { nextSurface: this.resume }),
      coverage,
      detail: this.detail,
      bounds: { min: this.whole.min, max: this.whole.max },
      owners: [...this.owned].map(([id, { min, max }]) => ({ id, bounds: { min, max } })),
      batches: [...this.streams].map(([material, s]) => ({
        material,
        positions: Float32Array.from(s.xyz),
        normals: Float32Array.from(s.normals),
        colors: Float32Array.from(s.colors),
        indices:
          s.xyz.length / 3 > 65535 ? Uint32Array.from(s.indices) : Uint16Array.from(s.indices),
        parts: s.parts,
      })),
    };
  }
}

/** One local frame for a piece of stock. +Z faces its verified approach. */
export class Stock {
  readonly cos: number;
  readonly sin: number;
  constructor(
    readonly mesh: Pick<SiteMesh, "detail"> & {
      /** Optional direct patch sink; observers still receive every triangle. */
      readonly indexed?: SiteMesh["indexed"];
      // Only the independent survey observer consumes these declarations.
      // Neither is transmitted by the worker or changes the draw stream.
      readonly observeSlots?: boolean;
      face(
        ...args: [
          ...Parameters<SiteMesh["face"]>,
          approachOnly?: true,
          optical?: OpticalSurface,
          solid?: boolean,
          // Independent mechanical role; never replaces the public label.
          flightRole?: string,
        ]
      ): void;
    },
    readonly owner: string | null,
    readonly origin: SitePoint,
    readonly yaw = 0,
  ) {
    this.cos = Math.cos(yaw);
    this.sin = Math.sin(yaw);
  }
  /** @param p - Local point. @returns World-space coordinates after rotation, then translation. */
  point(p: SitePoint): SitePoint {
    return [
      this.origin[0] + p[0] * this.cos + p[2] * this.sin,
      this.origin[1] + p[1],
      this.origin[2] - p[0] * this.sin + p[2] * this.cos,
    ];
  }
  /** @param p - Local origin. @param yaw - Relative yaw. @returns Child piece with the same owner. */
  child(p: SitePoint, yaw = 0): Stock {
    return new Stock(this.mesh, this.owner, this.point(p), this.yaw + yaw);
  }
  /** @param part - Persistent construction surface. @param mat - Shared finish.
   * @param color - sRGB paint. @param p - CCW local corners. */
  face(part: string, mat: SiteMaterial, color: Swatch, ...p: SitePoint[]): void {
    this.mesh.face(
      this.owner,
      part,
      mat,
      color,
      p.map((v) => this.point(v)),
    );
  }
  /** @returns Whether fine construction details belong in this representation. */
  get fine(): boolean {
    return this.mesh.detail === "near";
  }
}

/** Locate a picked triangle in a batched draw without changing its identity.
 * @param batch - Owning draw. @param face - Native zero-based triangle index. @returns Construction part, if covered. */
export function sitePartAtFace(batch: SiteBatch, face: number): SitePartRange | undefined {
  if (!Number.isInteger(face) || face < 0 || face >= batch.indices.length / 3) return undefined;
  let lo = 0,
    hi = batch.parts.length;
  while (lo < hi) {
    const m = (lo + hi) >>> 1,
      r = batch.parts[m];
    if (!r) return undefined;
    if (face < r.firstFace) hi = m;
    else if (face >= r.firstFace + r.faceCount) lo = m + 1;
    else return r;
  }
  return undefined;
}
