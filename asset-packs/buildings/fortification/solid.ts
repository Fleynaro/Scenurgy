import type { GalleryMesh, GalleryStock } from "@scenurgy/asset-sdk";
import { parseLocalId } from "@scenurgy/contracts";
import type { Vec3 } from "@scenurgy/contracts";
import type { EnclosureProfile } from "./profile";

type Role = "stone" | "mortar" | "trim" | "roof" | "wood";
type Paint = { rgb: number; stock: GalleryStock; roughness: number };
const tint = (rgb: number): [number, number, number] => [
  (rgb >>> 16) / 255,
  ((rgb >>> 8) & 255) / 255,
  (rgb & 255) / 255,
];
const outward = (a: Vec3, b: Vec3, c: Vec3): Vec3 => {
  const x = b[0] - a[0],
    y = b[1] - a[1],
    z = b[2] - a[2],
    u = c[0] - a[0],
    v = c[1] - a[1],
    w = c[2] - a[2];
  const n: Vec3 = [y * w - z * v, z * u - x * w, x * v - y * u],
    l = Math.hypot(...n);
  if (l < 1e-10) throw RangeError("Degenerate enclosure face");
  return [n[0] / l, n[1] / l, n[2] / l];
};
type Draw = {
  p: number[];
  n: number[];
  i: number[];
  c: number[];
  s: NonNullable<GalleryMesh["surfaces"]>[number][];
};
const dot = (a: Vec3, b: Vec3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
type Collider = { part: string; first: number; count: number };
/** The same convex masonry panels provide visual and contact witnesses.
 * Stone dressing never closes a doorway or changes the collision at Far. */
export class Masonry {
  readonly contact: number[] = [];
  readonly collision: Collider[] = [];
  private readonly draws = new Map<Role, Draw>();
  readonly paint: Record<Role, Paint>;
  constructor(
    readonly p: EnclosureProfile,
    readonly lod: 0 | 1 | 2,
  ) {
    this.paint = {
      stone: { rgb: p.stone, stock: "ashlar", roughness: 0.91 },
      mortar: { rgb: 0x9e9382, stock: "stone", roughness: 0.96 },
      trim: { rgb: p.trim, stock: "stone", roughness: 0.86 },
      roof: { rgb: p.roof, stock: "clay", roughness: 0.87 },
      wood: { rgb: 0x675045, stock: "timber", roughness: 0.83 },
    };
  }
  face(id: string, role: Role, pts: readonly Vec3[], out: Vec3, solid = true, shade = 1) {
    const a = pts[0],
      b = pts[1],
      c = pts[2];
    if (!a || !b || !c) throw RangeError("A face needs three points");
    const dir = outward(a, b, c);
    const flip = dot(dir, out) < 0;
    const normal: Vec3 = flip ? [-dir[0], -dir[1], -dir[2]] : dir;
    let d = this.draws.get(role);
    if (!d) {
      d = { p: [], n: [], i: [], c: [], s: [] };
      this.draws.set(role, d);
    }
    const first = d.i.length,
      base = d.p.length / 3,
      firstSolid = this.contact.length;
    if (base + pts.length > 65535) throw RangeError("Enclosure vertex budget exhausted");
    for (const v of pts) {
      d.p.push(...v);
      d.n.push(...normal);
      d.c.push(shade, shade, shade, 1);
    }
    for (let j = 2; j < pts.length; j++) {
      const q = pts[j - 1],
        r = pts[j];
      if (!q || !r) throw RangeError("Missing face vertex");
      if (solid) this.contact.push(...a, ...(flip ? r : q), ...(flip ? q : r));
      d.i.push(base, base + (flip ? j : j - 1), base + (flip ? j - 1 : j));
    }
    // Keep compound blocks individually identifiable, but batch finish draws.
    d.s.push({
      part: id,
      slot: parseLocalId("enclosure." + role, "/enclosure"),
      firstIndex: first,
      indexCount: d.i.length - first,
    });
    if (solid)
      this.collision.push({ part: id, first: firstSolid, count: this.contact.length - firstSolid });
  }
  /** @param a - Bottom convex ring, CCW viewed from +Y. @param b - Top
   * ring, same planar vertices paired. A sloping top sets the true deck. */
  prism(id: string, role: Role, a: readonly Vec3[], b: readonly Vec3[], solid = true, shade = 1) {
    if (a.length !== b.length || a.length < 3) throw RangeError("Unmatched prism rings");
    this.face(id, role, a, [0, -1, 0], solid, shade);
    this.face(id, role, b, [0, 1, 0], solid, shade);
    for (const [i, u] of a.entries()) {
      const j = (i + 1) % a.length,
        v = a[j],
        w = b[j],
        t = b[i];
      if (!v || !w || !t) throw RangeError("Open prism ring");
      this.face(id, role, [u, v, w, t], [-(v[2] - u[2]), 0, v[0] - u[0]], solid, shade);
    }
  }
  box(
    id: string,
    role: Role,
    x0: number,
    x1: number,
    y0: number,
    y1: number,
    z0: number,
    z1: number,
    solid = true,
    shade = 1,
  ) {
    const ring = (y: number): Vec3[] => [
      [x0, y, z0],
      [x0, y, z1],
      [x1, y, z1],
      [x1, y, z0],
    ];
    this.prism(id, role, ring(y0), ring(y1), solid, shade);
  }
  finish(): GalleryMesh[] {
    return [...this.draws].map(([r, d]) => {
      const p = this.paint[r];
      return {
        part: "enclosure." + r,
        material: "buildings:" + r,
        stock: p.stock,
        color: tint(p.rgb),
        roughness: p.roughness,
        metallic: 0,
        weathering: this.p.weathering,
        stockStrength: r === "stone" ? 0.82 : 0.66,
        positions: new Float32Array(d.p),
        normals: new Float32Array(d.n),
        colors: new Float32Array(d.c),
        indices: new Uint16Array(d.i),
        surfaces: d.s,
      };
    });
  }
  random(i: number) {
    let h = (this.p.seed + 0x9e3779b9 * i) | 0;
    h = Math.imul(h ^ (h >>> 16), 0x21f0aaad);
    return ((h ^ (h >>> 15)) >>> 0) / 4294967296;
  }
}
