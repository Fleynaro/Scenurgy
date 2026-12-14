import type { AssetPart, GalleryMesh, SurfaceSlot } from "@scenurgy/asset-sdk";
import type { Vec3 } from "@scenurgy/contracts";
import { parseSymbol } from "@scenurgy/contracts";
import { Facets } from "../../../shared/facets";
import { fixed } from "../../shared/assembly";
import type { MainPlan } from "./plan";
import type { HangarLod } from "./controls";
import { stock, key, local, need, type Role, type Coating } from "./identity";
import { finishes, patina } from "./material";
export const along: Vec3 = [1, 0, 0],
  up: Vec3 = [0, 1, 0],
  fore: Vec3 = [0, 0, 1],
  down: Vec3 = [0, -1, 0];
export const plus = (a: Vec3, b: Vec3, f = 1): Vec3 => [
  a[0] + f * b[0],
  a[1] + f * b[1],
  a[2] + f * b[2],
];
export const minus = (a: Vec3, b: Vec3) => plus(a, b, -1);
export const cross = (a: Vec3, b: Vec3): Vec3 => [
  a[1] * b[2] - a[2] * b[1],
  a[2] * b[0] - a[0] * b[2],
  a[0] * b[1] - a[1] * b[0],
];
export type UV = readonly [number, number];
export type Loop = readonly UV[];
/** Material-major writing, occurrence-major picking. Dimensions are metres
 * in the same room frame as the native floor, never view-space coordinates. */
export class Foundry extends Facets<MainPlan, Coating> {
  readonly parts: AssetPart[] = [{ id: local("main"), type: key("part.shell"), pose: fixed }];
  readonly slots: SurfaceSlot[] = [];
  readonly contact: number[] = [];
  private readonly datums = new Map<string, Vec3>([["main", [0, 0, 0]]]);
  private readonly assigned = new Map<string, string>();
  private counting = true;
  private triangles = 0;
  constructor(
    readonly p: MainPlan,
    readonly lod: HangarLod,
  ) {
    super("main", p, lod, 1);
  }
  /** @param id - Dot-separated component name. @param role - Meaning.
   * @param at - First physical point or reference datum in room space.
   * Choose the closest actual ancestor, not a fictional pick target. */
  partAt(id: string, role: Role, at: Vec3) {
    if (!this.counting || this.datums.has(id)) return;
    let parent = id;
    do {
      parent = parent.slice(0, parent.lastIndexOf("."));
    } while (!this.datums.has(parent) && parent.includes("."));
    if (!this.datums.has(parent)) parent = "main";
    this.parts.push({
      id: local(id),
      parent: local(parent),
      type: key("part." + role),
      pose: { position: minus(at, need(this.datums.get(parent))), rotation: fixed.rotation },
    });
    this.datums.set(id, at);
  }
  /** @param id - Surface owner. @param role - SDK part type. @param coat -
   * Finish. @param out - Preferred visible half-space. @param solid - Also
   * commit this facet to the LOD-independent CPU triangle stream. */
  facet(
    id: string,
    role: Role,
    coat: Coating,
    out: Vec3,
    a: Vec3,
    b: Vec3,
    c: Vec3,
    d?: Vec3,
    solid = false,
  ) {
    if (this.counting) {
      this.triangles += d ? 2 : 1;
      if (this.triangles > 138000 || this.parts.length > 12500)
        throw RangeError("Reduce main hangar fittings");
      this.partAt(id, role, plus(a, minus(c, a), 0.5));
      const slot = id + "." + coat;
      if (!this.assigned.has(slot)) {
        this.assigned.set(slot, id);
        const optical =
          coat === "haze" || coat === "field"
            ? {
                kind: "transmissive" as const,
                transmittance: 1 - (coat === "field" ? this.p.c.opacity : 0.43),
              }
            : { kind: "opaque" as const };
        this.slots.push({
          id: local(slot),
          part: local(id),
          appearance: key("finish." + coat),
          substance:
            stock[coat] === "field" ? key("field") : parseSymbol("star-wars:" + stock[coat], ""),
          optical,
        });
      }
      if (solid) {
        const n = cross(minus(b, d ?? a), minus(c, a)),
          reverse = n[0] * out[0] + n[1] * out[1] + n[2] * out[2] < 0;
        this.contact.push(...a, ...(reverse ? c : b), ...(reverse ? b : c));
        if (d) this.contact.push(...a, ...(reverse ? d : c), ...(reverse ? c : d));
      }
    }
    this.owner = id;
    this.face(coat, out, a, b, c, d);
  }
  /** @param draw - Pure occurrence traversal. @returns Batched transferable
   * position, normal, index and optional finish data with complete owners. */
  pour(draw: () => void): GalleryMesh[] {
    const palette = finishes(this.p.c),
      grade = this.lod === 2 ? undefined : patina(this.p.c, this.lod);
    return this.build(() => {
      draw();
      this.counting = false;
    }).map((b) => {
      const coat = b.id.slice(5) as Coating,
        m = palette[coat];
      return {
        part: "main",
        material: key("finish." + coat),
        ...m,
        ...(grade && stock[coat] === "alloy" ? grade(b) : {}),
        positions: b.positions,
        normals: b.normals,
        indices: b.indices,
        surfaces: b.surfaces.map((s) => ({ ...s, part: need(this.assigned.get(s.slot)) })),
      };
    });
  }
}
/** Local (u,v) plane with +w towards the room. One operator serves both
 * wall handednesses, sloping cornices, ceiling and the flight bulkhead.
 * All depth arguments measure distance towards the observer, not world Z. */
export class Plane {
  constructor(
    readonly f: Foundry,
    readonly origin: Vec3,
    readonly U: Vec3,
    readonly V: Vec3,
    readonly N: Vec3,
  ) {}
  at(u: number, v: number, d = 0) {
    return plus(plus(plus(this.origin, this.U, u), this.V, v), this.N, d);
  }
  /** Emit one convex polygon and optional return faces. A backing plate
   * already closes the rear; no invisible coplanar face is added to it. */
  shape(
    id: string,
    role: Role,
    paint: Coating,
    points: Loop,
    d: number,
    back?: number,
    solid = false,
  ) {
    const xyz = points.map(([u, v]) => this.at(u, v, d));
    const a = need(xyz[0]),
      b = need(xyz[1]),
      c = need(xyz[2]);
    if (xyz.length <= 4) this.f.facet(id, role, paint, this.N, a, b, c, xyz[3], solid);
    else
      for (let j = 2; j < xyz.length; j++)
        this.f.facet(id, role, paint, this.N, a, need(xyz[j - 1]), need(xyz[j]), undefined, solid);
    if (back === undefined) return;
    const centre: Vec3 = xyz.reduce<Vec3>((p, q) => plus(p, q, 1 / xyz.length), [0, 0, 0]);
    for (let j = 0; j < xyz.length; j++) {
      const A = need(xyz[j]),
        B = need(xyz[(j + 1) % xyz.length]);
      this.f.facet(
        id,
        role,
        paint,
        minus(A, centre),
        A,
        B,
        plus(B, this.N, back - d),
        plus(A, this.N, back - d),
        solid,
      );
    }
  }
  /** @param x - Centre along U. @param y - Centre along V. @param w - Width.
   * @param h - Height. @param d - Front depth. @param bevel - Corner clip. */
  plate(
    id: string,
    role: Role,
    paint: Coating,
    x: number,
    y: number,
    w: number,
    h: number,
    d: number,
    back?: number,
    bevel = 0,
    solid = false,
  ) {
    if (!(w > 0.0001 && h > 0.0001)) throw RangeError("Collapsed main hangar panel " + id);
    const l = x - w / 2,
      r = x + w / 2,
      b = y - h / 2,
      t = y + h / 2,
      a = Math.min(bevel, w * 0.45, h * 0.45);
    const loop: Loop =
      a > 0
        ? [
            [l + a, b],
            [r - a, b],
            [r, b + a],
            [r, t - a],
            [r - a, t],
            [l + a, t],
            [l, t - a],
            [l, b + a],
          ]
        : [
            [l, b],
            [r, b],
            [r, t],
            [l, t],
          ];
    this.shape(id, role, paint, loop, d, back, solid);
  }
  /** A planar line strip with square ends. Unlike a rectangular mesh the
   * stripe may connect any two inclined panel landmarks. */
  line(id: string, role: Role, coat: Coating, a: UV, b: UV, w: number, d: number, base?: number) {
    const dx = b[0] - a[0],
      dy = b[1] - a[1],
      k = (w * 0.5) / Math.hypot(dx, dy);
    const at = (p: UV, j: number): UV => [p[0] - dy * k * j, p[1] + dx * k * j];
    this.shape(id, role, coat, [at(a, -1), at(b, -1), at(b, 1), at(a, 1)], d, base);
  }
}
