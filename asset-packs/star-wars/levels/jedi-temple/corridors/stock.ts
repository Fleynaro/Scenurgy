import type { AssetPart, GalleryMesh, SurfaceSlot } from "@scenurgy/asset-sdk";
import type { Vec3 } from "@scenurgy/contracts";
import { Facets } from "../../../shared/facets";
import { fixed } from "../../shared/assembly";
import { key, local, substance, type Paint, type Role } from "./identity";
import { makeCoats } from "./stone";
import type { CorridorPlan } from "./plan";
import type { Detail } from "./controls";

export const X: Vec3 = [1, 0, 0],
  Y: Vec3 = [0, 1, 0],
  Z: Vec3 = [0, 0, 1];
export const minus = (a: Vec3, b: Vec3): Vec3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
export const unit = (v: Vec3, s: number): Vec3 => [s * v[0], s * v[1], s * v[2]];
export const centre = (a: Vec3, b: Vec3): Vec3 => [
  (a[0] + b[0]) / 2,
  (a[1] + b[1]) / 2,
  (a[2] + b[2]) / 2,
];
export const tau = 2 * Math.PI;

/** Per-build two-pass surface writer. Only the sizing pass records contact,
 * occurrences and their optical ownership. A material occupies a single
 * draw even when its surface ranges describe many independently hit piers. */
export class Mason extends Facets<CorridorPlan, Paint> {
  readonly parts: AssetPart[] = [{ id: local("walk"), type: key("part.corridor"), pose: fixed }];
  readonly slots: SurfaceSlot[] = [];
  readonly contact: number[] = [];
  /** Count once during sizing, without collecting a scene-space light list. */
  lampCount = 0;
  private readonly origins = new Map<string, Vec3>([["walk", fixed.position]]);
  private readonly owners = new Map<string, string>();
  recording = true;
  /** @param p - Admitted drawing. @param lod - Current optical level. */
  constructor(
    readonly p: CorridorPlan,
    readonly lod: Detail,
  ) {
    super("walk", p, lod, 1);
  }
  /** @param id - Stable physical occurrence. @param role - Catalog type.
   * @param at - Model-space origin converted once to its parent's frame. */
  record(id: string, role: Role, at: Vec3) {
    if (!this.recording || this.origins.has(id)) return;
    let parent = id;
    while (!this.origins.has(parent))
      parent = parent.includes(".") ? parent.slice(0, parent.lastIndexOf(".")) : "walk";
    const position = minus(at, this.origins.get(parent) ?? fixed.position);
    this.origins.set(id, at);
    this.parts.push({
      id: local(id),
      parent: local(parent),
      type: key("part." + role),
      pose: { position, rotation: fixed.rotation },
    });
  }
  /** @param a,b,c,d - Physical perimeter in metres. @param n - Exterior
   * hint; use either winding even on reflected walls. Contact winding must
   * agree with the CCW optical face selected by the shared Facets writer. */
  solid(n: Vec3, a: Vec3, b: Vec3, c: Vec3, d?: Vec3) {
    if (!this.recording) return;
    const [x, y, z] = minus(b, d ?? a),
      [u, v, w] = minus(c, a);
    const flip = (y * w - z * v) * n[0] + (z * u - x * w) * n[1] + (x * v - y * u) * n[2] < 0;
    this.contact.push(...a, ...(flip ? c : b), ...(flip ? b : c));
    if (d) this.contact.push(...a, ...(flip ? d : c), ...(flip ? c : d));
  }
  /** @param id - Unique feature address. @param role - Semantic type.
   * @param paint - Surface coat. @param n - Normal hint. @param a,b,c,d -
   * Convex loop; omit d for a triangle. @param solid - Include this face
   * in the invariant contact shell, never enabled for detail-only surfaces. */
  patch(
    id: string,
    role: Role,
    paint: Paint,
    n: Vec3,
    a: Vec3,
    b: Vec3,
    c: Vec3,
    d?: Vec3,
    solid = false,
  ) {
    this.owner = id;
    if (this.recording) {
      this.record(id, role, centre(a, c));
      const slot = id + "." + paint;
      if (!this.owners.has(slot)) {
        this.owners.set(slot, id);
        this.slots.push({
          part: local(id),
          id: local(slot),
          appearance: key("finish." + paint),
          substance: substance(paint),
          optical:
            paint === "glass"
              ? { kind: "transmissive", transmittance: 1 - this.p.c.glassOpacity }
              : { kind: "opaque" },
        });
      }
      if (solid) this.solid(n, a, b, c, d);
    }
    this.face(paint, n, a, b, c, d);
  }
  /** @param emit - Pure emitter with stable traversal; called twice.
   * @returns Shared PBR draws and exact semantic ranges for picking. */
  draw(emit: () => void): GalleryMesh[] {
    const buffers = this.build(() => {
      emit();
      this.recording = false;
    });
    const response = makeCoats(this.p, this.lod);
    return buffers.map((b) => {
      const paint = b.id.slice(5) as Paint;
      return {
        part: "walk",
        material: key("finish." + paint),
        positions: b.positions,
        normals: b.normals,
        indices: b.indices,
        ...response(paint, b.positions, b.normals),
        surfaces: b.surfaces.map((r) => {
          const part = this.owners.get(r.slot);
          if (!part) throw Error("Unbound temple surface " + r.slot);
          return { ...r, part };
        }),
      };
    });
  }
}

/** Panel jig: (U,V) are along the surface, n points into the room. A
 * reflected jig need not be right handed: the facet normal hint is explicit. */
export class Panel {
  constructor(
    readonly w: Mason,
    readonly o: Vec3,
    readonly u: Vec3,
    readonly v: Vec3,
    readonly n: Vec3,
  ) {}
  /** @param x,y - Coordinates on this plane. @param d - Positive relief.
   * @returns Unscaled XYZ metres in the module frame. */
  at(x: number, y: number, d = 0): Vec3 {
    const f = (k: 0 | 1 | 2) => this.o[k] + x * this.u[k] + y * this.v[k] + d * this.n[k];
    return [f(0), f(1), f(2)];
  }
  /** Offset a work plane without changing the bearing of attached stock. */
  move(x: number, y: number, d = 0) {
    return new Panel(this.w, this.at(x, y, d), this.u, this.v, this.n);
  }
  /** @param id,role,paint - Surface identity. @param a,b - U endpoints.
   * @param bottom,top - V endpoints. @param d - Face depth.
   * @param back - Optional extrusion back. @param solid - Keep real returns
   * in collision; decorative laminates should omit both optional values. */
  rect(
    id: string,
    role: Role,
    paint: Paint,
    a: number,
    b: number,
    bottom: number,
    top: number,
    d = 0,
    back?: number,
    solid = false,
  ) {
    if (!(b > a && top > bottom)) throw RangeError("Collapsed temple stock: " + id);
    const p = this.at(a, bottom, d),
      q = this.at(b, bottom, d),
      r = this.at(b, top, d),
      s = this.at(a, top, d);
    this.w.patch(id, role, paint, this.n, p, q, r, s, solid);
    if (back === undefined) return;
    const A = this.at(a, bottom, back),
      B = this.at(b, bottom, back),
      C = this.at(b, top, back),
      D = this.at(a, top, back);
    this.w.patch(id, role, paint, unit(this.u, -1), p, A, D, s, solid);
    this.w.patch(id, role, paint, this.u, q, B, C, r, solid);
    this.w.patch(id, role, paint, unit(this.v, -1), p, A, B, q, solid);
    this.w.patch(id, role, paint, this.v, s, D, C, r, solid);
  }
  /** @param outer,inner - Radial bounds in metres, zero for a disc.
   * @param d - Relief depth. @param start,sweep - Arc in radians. */
  ring(
    id: string,
    role: Role,
    paint: Paint,
    outer: number,
    inner: number,
    d: number,
    start = 0,
    sweep = tau,
  ) {
    const steps = Math.ceil((([32, 16, 8] as const)[this.w.lod] * sweep) / tau);
    const point = (r: number, t: number) => this.at(r * Math.cos(t), r * Math.sin(t), d);
    for (let j = 0; j < steps; j++) {
      const a = start + (sweep * j) / steps,
        b = start + (sweep * (j + 1)) / steps;
      this.w.patch(
        id,
        role,
        paint,
        this.n,
        point(outer, a),
        point(outer, b),
        point(inner, b),
        inner ? point(inner, a) : undefined,
      );
    }
  }
}
