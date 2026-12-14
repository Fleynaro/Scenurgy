import {
  applyPose,
  rotateVector,
  type GeometryBatch,
  type GalleryGeometryQuality as Tier,
  type LocalPose,
  type SurfaceRange,
} from "@scenurgy/asset-sdk";
import type { Vec3, LocalId } from "@scenurgy/contracts";
import { inspectSection } from "./inspection";
import { local, type Finish } from "./controls";
export type V = Vec3;
export type Level = 0 | 1 | 2;
export const turn = 2 * Math.PI;
/** @param a - Start point. @param b - End point. @param t - Fraction along the chord. */
export const mix = (a: V, b: V, t: number): V => [
  a[0] + t * (b[0] - a[0]),
  a[1] + t * (b[1] - a[1]),
  a[2] + t * (b[2] - a[2]),
];
/** @param position - Asset position (m). @param yaw - Sweep from +X toward +Z.
 * @param lean - Inclination in radians from vertical toward the specified azimuth.
 * Quaternion product Ry(-yaw) Rz(-lean) puts local Y on the beam axis. */
export function pose(position: V, yaw = 0, lean = 0): LocalPose {
  const sy = Math.sin(-yaw / 2),
    cy = Math.cos(-yaw / 2),
    sz = Math.sin(-lean / 2),
    cz = Math.cos(-lean / 2);
  return { position, rotation: [sy * sz, sy * cz, cy * sz, cy * cz] };
}
/** One solid or annular frustum with local Y along the extrusion. */
export interface Section {
  /** Frame at centre of axis. */ frame: LocalPose;
  /** Full axial distance (m). */ length: number;
  /** Half-width in local X. */ rx: number;
  /** Half-depth in local Z. */ rz: number;
  /** Circular if true; otherwise a milled rectangle. */ round: boolean;
  /** End section relative to start. */ taper: number;
  /** Opening radius / outer radius; zero means solid. */ bore: number;
}
/** @param s - Analytical member. @param level - Requested representation.
 * Rectangular stock changes from two chamfer cuts per corner to one to none.
 * Thin cord needs fewer sides than a public clock or basin seen at eye level. */
function sides(s: Section, level: Level) {
  if (!s.round) return [12, 8, 4][level] ?? 4;
  return (s.rx < 0.021 ? [8, 6, 4] : s.rx < 0.15 ? [16, 10, 6] : [48, 32, 16])[level] ?? 4;
}
/** @param s - Prepared primitive. @param level - Requested representation.
 * Caps use two fans on solid stock, two annular strips on bored stock. Smooth
 * surfaces share one vertex per station, chamfer strips have hard normals. */
export function cost(s: Section, level: Level) {
  const n = sides(s, level);
  return s.bore > 0
    ? { triangles: 8 * n, vertices: 8 * n }
    : { triangles: 4 * n, vertices: (s.round ? 4 : 6) * n + 2 };
}
/** One batch per appearance. Semantic slots partition the single draw. */
export class Draw {
  private readonly pos: number[] = [];
  private readonly normals: number[] = [];
  private readonly faces: number[] = [];
  private readonly ranges: SurfaceRange[] = [];
  /** @param point - Transformed position. @param normal - Asset-space outward unit vector. */
  private vertex(point: V, normal: V) {
    const i = this.pos.length / 3;
    this.pos.push(...point);
    this.normals.push(...normal);
    return i;
  }
  /** @param id - Immutable feature address. @param sections - Segments of one
   * continuous logical member. @param level - Requested fidelity only.
   * @param tier - Independent profile budget. @param role - Installed function.
   * @param path - Original stations of a strand, including its two endpoints. */
  add(
    id: LocalId,
    sections: readonly [Section, ...Section[]],
    level: Level,
    tier: Tier,
    role: string,
    path?: readonly V[],
  ) {
    const firstIndex = this.faces.length;
    if (level === 0 && (tier === "high" || tier === "ultra")) {
      inspectSection(sections[0], role, path, tier, (p, v) => this.vertex(p, v), this.faces);
    } else {
      // Eco uses the lighter section cutter, not Mid's inventory of parts.
      for (const s of sections) this.cut(s, level === 0 && tier === "eco" ? 1 : level);
    }
    this.ranges.push({ slot: id, firstIndex, indexCount: this.faces.length - firstIndex });
  }
  /** @param s - Section in its own frame. @param level - Radial resolution.
   * All positions are transformed once on output; no separate draw per member. */
  private cut(s: Section, level: Level) {
    const { rx, rz, length, taper, bore, frame, round } = s;
    const n = sides(s, level),
      start = this.pos.length / 3;
    const normal = (x: number, y: number, z: number) => {
      const d = Math.hypot(x, y, z);
      return rotateVector([x / d, y / d, z / d], frame.rotation);
    };
    // Mill at most 15% of the smaller half-section. Consecutive quarter arcs
    // meet via straight rails; this stays convex even on an extremely flat board.
    const ring = Array.from({ length: n }, (_, i): readonly [number, number] => {
      if (round) return [rx * Math.cos((turn * i) / n), rx * Math.sin((turn * i) / n)];
      const k = Math.floor(i / (n / 4)),
        x = k === 0 || k === 3 ? 1 : -1,
        z = k < 2 ? 1 : -1;
      if (n === 4) return [x * rx, z * rz];
      const a = ((k + (i % (n / 4)) / (n / 4 - 1)) * turn) / 4,
        bevel = 0.15 * Math.min(rx, rz);
      return [x * (rx - bevel) + bevel * Math.cos(a), z * (rz - bevel) + bevel * Math.sin(a)];
    });
    const xy = (i: number) => {
      const q = ring[i % n];
      if (!q) throw Error("Invalid section");
      return q;
    };
    const point = (i: number, top: boolean, scale = 1) => {
      const [x, z] = xy(i),
        r = scale * (top ? taper : 1);
      return applyPose([r * x, (top ? 0.5 : -0.5) * length, r * z], frame);
    };
    // +Y cross increasing azimuth points outward on the exterior wall.
    // With taper, the axial component is minus radial growth / section length.
    for (let i = 0; i < n; i++) {
      const [x, z] = xy(i),
        [xx, zz] = xy(i + 1);
      if (round) {
        const v = normal(x / rx, ((1 - taper) * rx) / length, z / rz);
        const a = this.vertex(point(i, false), v),
          b = this.vertex(point(i, true), v),
          c = start + 2 * ((i + 1) % n);
        this.faces.push(a, b, c + 1, a, c + 1, c);
      } else {
        const nx = zz - z,
          nz = x - xx,
          v = normal(nx, ((1 - taper) * (nx * x + nz * z)) / length, nz);
        const a = this.vertex(point(i, false), v),
          b = this.vertex(point(i, true), v),
          c = this.vertex(point(i + 1, true), v),
          d = this.vertex(point(i + 1, false), v);
        this.faces.push(a, b, c, a, c, d);
      }
    }
    if (bore) {
      const first = this.pos.length / 3;
      for (let i = 0; i < n; i++) {
        const [x, z] = xy(i),
          v = normal(-x / rx, ((taper - 1) * rx * bore) / length, -z / rz);
        const a = this.vertex(point(i, false, bore), v),
          b = this.vertex(point(i, true, bore), v),
          c = first + 2 * ((i + 1) % n);
        this.faces.push(a, c + 1, b, a, c, c + 1);
      }
    }
    // Separate normal seams on both caps. An annular rim must never contain a
    // centre fan: a vertical pick through a basket has to see the floor below.
    for (const top of [false, true]) {
      const v = normal(0, top ? 1 : -1, 0),
        first = this.pos.length / 3;
      if (!bore) this.vertex(applyPose([0, (top ? 0.5 : -0.5) * length, 0], frame), v);
      for (let i = 0; i < n; i++) {
        const a = this.vertex(point(i, top), v);
        if (bore) {
          const b = this.vertex(point(i, top, bore), v),
            c = first + 2 * ((i + 1) % n);
          if (top) this.faces.push(a, b, c + 1, a, c + 1, c);
          else this.faces.push(a, c + 1, b, a, c, c + 1);
        } else {
          const b = first + 1 + ((i + 1) % n);
          this.faces.push(first, top ? b : a, top ? a : b);
        }
      }
    }
  }
  /** @param key - Stock identity. @returns Transferable, freshly owned arrays. */
  seal(key: Finish): GeometryBatch {
    const Index = this.pos.length / 3 <= 65536 ? Uint16Array : Uint32Array;
    return {
      id: local("batch." + key),
      positions: Float32Array.from(this.pos),
      normals: Float32Array.from(this.normals),
      indices: Index.from(this.faces),
      mapping: { kind: "triplanar", metresPerUnit: 0.36 },
      surfaces: this.ranges,
    };
  }
}
