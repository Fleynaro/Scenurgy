import type { GalleryMesh, SurfaceRange } from "@scenurgy/asset-sdk";
import { parseLocalId } from "@scenurgy/contracts";
import type { Vec3 } from "@scenurgy/contracts";
import type { Finish } from "../plan/spec";
import { offset, tau } from "../plan/spatial";

/** @param material - Fully qualified draw slot.
 * @returns Only the near inspection grain, never a signed construction field.
 * Both the viewer and the worker transport use this exact projection. */
export function inspectionGrain(material: string) {
  return material === "levels:basalt" || material === "levels:calcite"
    ? ({ kind: "grain", strength: 0.74 } as const)
    : undefined;
}

export type Paint =
  | "calcite"
  | "basalt"
  | "wainscot"
  | "wall"
  | "deck"
  | "rib"
  | "pipe"
  | "accent"
  | "leaves"
  | "light"
  | "button"
  | "glass"
  | "cavity"
  | "diffuser"
  | "worn"
  | "steel";
export type Detail = 0 | 1 | 2;
type Group = {
  p: number[];
  n: number[];
  i: number[];
  surfaces: (SurfaceRange & { part: string; contactOffset?: number })[];
};
export const up: Vec3 = [0, 1, 0];
export const sub = (a: Vec3, b: Vec3): Vec3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
export const shift = (a: Vec3, b: Vec3, s = 1): Vec3 => [
  a[0] + b[0] * s,
  a[1] + b[1] * s,
  a[2] + b[2] * s,
];
export const mix = (a: Vec3, b: Vec3, t: number) => shift(a, sub(b, a), t);
export const cross = (a: Vec3, b: Vec3): Vec3 => [
  a[1] * b[2] - a[2] * b[1],
  a[2] * b[0] - a[0] * b[2],
  a[0] * b[1] - a[1] * b[0],
];
/** @param a - Nonzero direction. @returns Unit direction in model space. */
export function unit(a: Vec3): Vec3 {
  const d = Math.hypot(...a);
  if (!(d > 1e-10)) throw new RangeError("Collapsed level axis");
  return [a[0] / d, a[1] / d, a[2] / d];
}
/** @param a - Vertex. @returns Actual float32 coordinate used by CPU and GPU.
 * Rounding before computing the normal avoids certifying a triangle in
 * binary64 which collapses at deployment precision. */
function packed(a: Vec3): Vec3 {
  return [Math.fround(a[0]), Math.fround(a[1]), Math.fround(a[2])];
}
/** @param p - Material channel. @param f - Construction finish. @returns Physical substance independently of finish. */
export function substance(p: Paint, f: Finish) {
  if (
    p === "basalt" ||
    p === "calcite" ||
    ((p === "wall" || p === "deck") && (f.courses > 0 || f.erosion > 0))
  )
    return "stone";
  if (p === "wainscot") return "plaster";
  return p === "leaves"
    ? "plant"
    : p === "glass"
      ? "glass"
      : p === "diffuser" || p === "light" || p === "button"
        ? "polymer"
        : "alloy";
}
/** @param p - Material channel. @param f - Sparse overrides already resolved.
 * @returns Bounded PBR appearance. Abandonment acts on reflectance and hue
 * independently of the binary failure of any one lamp or missing panel. */
export function finish(p: Paint, f: Finish) {
  const rgb =
    p === "glass"
      ? f.glassTint
      : p === "cavity"
        ? 0x10161e
        : p === "worn"
          ? 0x704536
          : p === "steel"
            ? 0x919da7
            : p === "diffuser"
              ? 0xfffaec
              : f[p];
  const lit = p === "light" || p === "button" || p === "diffuser",
    opaque = !lit && p !== "glass";
  const tone = (n: number) =>
    (((rgb >> n) & 255) / 255) * (1 - (opaque ? f.abandonment * 0.34 : 0));
  return {
    color: [tone(16), tone(8), tone(0)] as const,
    emission: lit ? f.glow * (p === "diffuser" ? 1.45 : 1) : 0,
    roughness:
      p === "glass"
        ? 0.13
        : Math.max(
            0.03 * f.wetness,
            Math.min(1, f.roughness + 0.35 * f.abandonment) * (1 - 0.78 * f.wetness),
          ),
    metallic: substance(p, f) === "alloy" ? f.metal : 0,
    weathering: opaque ? Math.min(1, 0.08 + f.abandonment * 0.78 + f.damage * 0.13) : 0,
    opacity: p === "glass" ? f.glass : 1,
  };
}
/** @param groups - Actual per-paint buffers. @param amount - 0 leaves
 * the exact packed face normals; 1 smooths only the mineral work.
 * @returns After a bounded two-pass weld. Scope by surface family so the
 * shared sill cannot smooth the floor into the wall. Store sums only for
 * affected vertices, across paint splits, never globally across modules. */
function soften(groups: ReadonlyMap<Paint, Group>, amount: number) {
  if (!amount) return;
  const sums = new Map<string, Vec3>();
  for (const write of [false, true]) {
    for (const { p, n, surfaces } of groups.values())
      for (const face of surfaces) {
        const family = face.part.includes(".bed.")
          ? "wall"
          : face.part.endsWith(".roof")
            ? "roof"
            : face.part.endsWith(".crust")
              ? "floor"
              : "";
        if (!family) continue;
        for (let k = 3 * face.firstIndex; k < 3 * (face.firstIndex + face.indexCount); k += 3) {
          const key = family + String(p[k]) + "," + String(p[k + 1]) + "," + String(p[k + 2]);
          const normal: Vec3 = [n[k] ?? 0, n[k + 1] ?? 0, n[k + 2] ?? 0];
          const sum = sums.get(key);
          if (!write) {
            sums.set(key, sum ? shift(sum, normal) : normal);
            continue;
          }
          if (!sum || Math.hypot(...sum) < 1e-7) continue;
          const blend = mix(normal, unit(sum), amount);
          // Do not invert a sharp lip where differently wound banks meet.
          if (blend[0] * normal[0] + blend[1] * normal[1] + blend[2] * normal[2] < 0.05) continue;
          const v = unit(blend);
          n[k] = v[0];
          n[k + 1] = v[1];
          n[k + 2] = v[2];
        }
      }
  }
}

/** Linear CPU writer for one independent module. The optical map is a
 * partition of the *actual* generated indices. Scalar transforms and
 * ownership are never inferred from draw order or from a camera ray. */
export class Skin {
  readonly groups = new Map<Paint, Group>();
  /** Contact excludes paint, vines and other nonstructural embellishments. */
  readonly contact: number[] = [];
  readonly types = new Map<string, string>();
  private triangles = 0;
  constructor(
    readonly prefix: string,
    readonly style: Finish,
    readonly lod: Detail,
    readonly seed: number,
  ) {}
  /** @param label - Component address relative to this module. @param paint -
   * Prepared slot. @param a - First corner. @param b - Second corner.
   * @param c - Third corner. @param solid - Structural surface, not a decal.
   * @returns After one finite triangle, omitting collapsed halves of tapered quads. */
  tri(label: string, paint: Paint, a: Vec3, b: Vec3, c: Vec3, solid = false) {
    const A = packed(a),
      B = packed(b),
      C = packed(c),
      axis = cross(sub(B, A), sub(C, A));
    if (Math.hypot(...axis) <= 1e-10) return;
    if (++this.triangles > 100000) throw new RangeError("Module triangle budget exhausted");
    const normal = unit(axis),
      part = this.prefix + "." + label;
    if (!this.types.has(part))
      this.types.set(
        part,
        label
          .split(".")
          .filter((v) => /^[a-z]/iu.test(v))
          .at(-1) ?? "fitting",
      );
    let group = this.groups.get(paint);
    if (!group) {
      group = { i: [], p: [], n: [], surfaces: [] };
      this.groups.set(paint, group);
    }
    const prev = group.surfaces.at(-1);
    if (
      prev?.part === part &&
      (solid
        ? prev.contactOffset !== undefined &&
          prev.contactOffset + prev.indexCount * 3 === this.contact.length
        : prev.contactOffset === undefined)
    )
      group.surfaces[group.surfaces.length - 1] = { ...prev, indexCount: prev.indexCount + 3 };
    else
      group.surfaces.push({
        part,
        slot: parseLocalId(part + "." + paint, ""),
        // Reconstruct structural triangles from the transferred indexed
        // draws without shipping a second full set of positions.
        ...(solid ? { contactOffset: this.contact.length } : {}),
        firstIndex: group.i.length,
        indexCount: 3,
      });
    const i = group.p.length / 3;
    group.p.push(...A, ...B, ...C);
    group.n.push(...normal, ...normal, ...normal);
    group.i.push(i, i + 1, i + 2);
    if (solid) this.contact.push(...A, ...B, ...C);
  }
  /** @param id - Structural address. @param paint - Slot channel. @param a -
   * First. @param b - Second. @param c - Third. @param d - Fourth, all CCW.
   * @param solid - Include both triangles in the invariant contact mesh.
   * @returns Same diagonal on twisted bays at every representation. */
  quad(id: string, paint: Paint, a: Vec3, b: Vec3, c: Vec3, d: Vec3, solid = false) {
    this.tri(id, paint, a, b, c, solid);
    this.tri(id, paint, a, c, d, solid);
  }
  /** @param id - Individual address. @param paint - Shared finish. @param p -
   * Centre. @param yaw - Heading of the first horizontal extent in radians.
   * @param l - Longitudinal size, m. @param w - Lateral size, m.
   * @param h - Vertical size, m. @returns Six outward faces, not a physics box. */
  box(id: string, paint: Paint, p: Vec3, yaw: number, l: number, w: number, h: number) {
    if (Math.min(l, w, h) < 1e-5) return;
    const corner = (u: number, v: number, j: number) =>
      offset(p, yaw, (u * l) / 2, (v * w) / 2, (j * h) / 2);
    const a = corner(-1, -1, -1),
      b = corner(1, -1, -1),
      c = corner(1, 1, -1),
      d = corner(-1, 1, -1);
    const A = shift(a, up, h),
      B = shift(b, up, h),
      C = shift(c, up, h),
      D = shift(d, up, h);
    this.quad(id, paint, a, b, c, d);
    this.quad(id, paint, A, D, C, B);
    this.quad(id, paint, a, A, B, b);
    this.quad(id, paint, b, B, C, c);
    this.quad(id, paint, c, C, D, d);
    this.quad(id, paint, d, D, A, a);
  }
  /** @param id - Stable individual address. @param p - Slot. @param a - Start.
   * @param b - End. @param r - Radius (m). @param count - Side count.
   * @returns Closed extrusion; choose a different reference for vertical pipes. */
  pipe(id: string, p: Paint, a: Vec3, b: Vec3, r: number, count = this.lod === 0 ? 8 : 5) {
    if (Math.hypot(...sub(a, b)) < 1e-4) return;
    const n = unit(sub(b, a)),
      u = unit(cross(n, Math.abs(n[1]) > 0.95 ? [1, 0, 0] : up)),
      v = cross(n, u);
    const at = (x: Vec3, t: number) => shift(shift(x, u, r * Math.cos(t)), v, r * Math.sin(t));
    for (let i = 0; i < count; i++) {
      const s = (tau * i) / count,
        t = (tau * (i + 1)) / count,
        A = at(a, s),
        B = at(a, t),
        C = at(b, t),
        D = at(b, s);
      this.quad(id, p, A, B, C, D);
      this.tri(id, p, a, B, A);
      this.tri(id, p, b, D, C);
    }
  }
  /** @returns One transferable batch per appearance. Index address owns
   * the face even where consecutive parts share identical physical paint. */
  meshes(): GalleryMesh[] {
    soften(this.groups, this.style.rockSoftness);
    return Array.from(this.groups, ([paint, g]) => ({
      part: this.prefix,
      material: "levels:" + paint,
      ...finish(paint, this.style),
      positions: new Float32Array(g.p),
      normals: new Float32Array(g.n),
      indices: g.p.length / 3 < 65536 ? new Uint16Array(g.i) : new Uint32Array(g.i),
      surfaces: g.surfaces,
    }));
  }
}
