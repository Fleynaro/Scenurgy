import type {
  AssetPart,
  AttachmentPort,
  GalleryMesh,
  LocalPose,
  SupportPort,
  SurfaceSlot,
} from "@scenurgy/asset-sdk";
import type { Vec3 } from "@scenurgy/contracts";
import { Facets } from "../../../shared/facets";
import { finishes, local, sym, type Feature, type Paint } from "./identity";
import { deckPort, type DeckLod, type DeckPlan } from "./layout";

export const up: Vec3 = [0, 1, 0],
  down: Vec3 = [0, -1, 0],
  tau = 2 * Math.PI;
export const origin: LocalPose = { position: [0, 0, 0], rotation: [0, 0, 0, 1] };
export type Point = readonly [number, number];
export type Loop = readonly Point[];
export type Layer = "both" | "view" | "solid";
/** Every decorative layer is optical unless explicitly structural. Weight-
 * bearing faces are emitted once into a separate, stable XYZ contact stream. */
export class DeckStock extends Facets<DeckPlan, Paint> {
  readonly parts: AssetPart[] = [{ id: local("deck"), pose: origin, type: sym("part.deck") }];
  readonly slots: SurfaceSlot[] = [];
  readonly solids: number[] = [];
  readonly supports: SupportPort[] = [];
  readonly ends: AttachmentPort[] = [];
  private readonly known = new Set<string>();
  private readonly coatings = new Map<string, string>();
  private counting = true;
  constructor(
    readonly p: DeckPlan,
    readonly lod: DeckLod,
  ) {
    super("deck", p, lod, 1);
  }
  /** @param at - One real bearing or reference point in the deck frame.
   * Load limits in N are game constraints, not an engineering rating. */
  support(id: string, at: Vec3, load = 4000) {
    if (this.counting)
      this.supports.push({
        ...deckPort("rest." + id, at, 0, sym("rest")),
        mode: "supports",
        loadNewtons: load,
      });
  }
  /** @param at - The seam’s floor centre. Local +Z points out of this edge. */
  end(id: string, at: Vec3, yaw: number) {
    if (this.counting) this.ends.push(deckPort(id, at, yaw, sym("flight")));
  }
  /** Retain the first physical datum even when a later coating has fewer
   * triangles. IDs and slots are keyed to the component, never a draw index. */
  datum(id: string, role: Feature, at: Vec3) {
    if (!this.counting || this.known.has(id)) return;
    this.known.add(id);
    this.parts.push({
      id: local(id),
      parent: local("deck"),
      type: sym("part." + role),
      pose: { position: at, rotation: origin.rotation },
    });
  }
  /** @param out - Preferred outward direction used for winding. The contact
   * triangles must face the same way as the independently batched graphics. */
  skin(
    id: string,
    role: Feature,
    paint: Paint,
    out: Vec3,
    a: Vec3,
    b: Vec3,
    c: Vec3,
    d?: Vec3,
    layer: Layer = "view",
  ) {
    if (this.counting && layer !== "view") {
      const x = b[0] - a[0],
        y = b[1] - a[1],
        z = b[2] - a[2],
        u = c[0] - a[0],
        v = c[1] - a[1],
        w = c[2] - a[2];
      const flip =
        (y * w - z * v) * out[0] + (z * u - x * w) * out[1] + (x * v - y * u) * out[2] < 0;
      this.solids.push(...a, ...(flip ? c : b), ...(flip ? b : c));
      if (d) this.solids.push(...a, ...(flip ? d : c), ...(flip ? c : d));
    }
    if (layer === "solid") return;
    if (this.counting) {
      this.datum(id, role, [(a[0] + c[0]) / 2, (a[1] + c[1]) / 2, (a[2] + c[2]) / 2]);
      const slot = id + "." + paint;
      if (!this.coatings.has(slot)) {
        this.coatings.set(slot, id);
        this.slots.push({
          id: local(slot),
          part: local(id),
          appearance: sym("finish." + paint),
          substance: sym("substance." + finishes[paint]),
          optical: { kind: "opaque" },
        });
      }
    }
    this.owner = id;
    this.face(paint, out, a, b, c, d);
  }
  /** Convex floor footprint. Degenerate boundary fragments at material
   * intersections have no surface area, hence no slot or physics triangle. */
  flat(id: string, role: Feature, paint: Paint, loop: Loop, y: number, layer: Layer = "view") {
    const a = loop[0];
    if (!a) return;
    for (let i = 1; i + 1 < loop.length; i++) {
      const b = required(loop[i]),
        c = required(loop[i + 1]);
      if (Math.abs((b[0] - a[0]) * (c[1] - a[1]) - (c[0] - a[0]) * (b[1] - a[1])) < 1e-8) continue;
      this.skin(id, role, paint, up, at(a, y), at(b, y), at(c, y), undefined, layer);
    }
  }
  /** Axis-aligned rectangle on the upper face of a tread or floor. */
  tile(
    id: string,
    role: Feature,
    paint: Paint,
    x0: number,
    x1: number,
    z0: number,
    z1: number,
    y: number,
    layer: Layer = "view",
  ) {
    if (!(x1 > x0 && z1 > z0)) throw RangeError("Invalid sheet " + id);
    this.skin(id, role, paint, up, [x0, y, z0], [x0, y, z1], [x1, y, z1], [x1, y, z0], layer);
  }
  /** Solid rectangular stock in room coordinates; terminations may share
   * end frames but never inherit the neighbouring panel's semantic identity. */
  block(
    id: string,
    role: Feature,
    paint: Paint,
    x0: number,
    x1: number,
    y0: number,
    y1: number,
    z0: number,
    z1: number,
    layer: Layer = "view",
  ) {
    if (!(y1 > y0)) throw RangeError("Invalid stock " + id);
    this.datum(id, role, [(x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2]);
    this.tile(id, role, paint, x0, x1, z0, z1, y1, layer);
    this.skin(id, role, paint, down, [x0, y0, z0], [x1, y0, z0], [x1, y0, z1], [x0, y0, z1], layer);
    this.wall(id, role, paint, rect(x0, x1, z0, z1), y0, y1, layer);
  }
  /** CCW in XZ; a descending span faces INTO a recessed footprint. */
  wall(
    id: string,
    role: Feature,
    paint: Paint,
    loop: Loop,
    from: number,
    to: number,
    layer: Layer = "both",
  ) {
    const sign = to > from ? 1 : -1;
    for (let i = 0; i < loop.length; i++) {
      const a = required(loop[i]),
        b = required(loop[(i + 1) % loop.length]);
      this.skin(
        id,
        role,
        paint,
        [sign * (b[1] - a[1]), 0, sign * (a[0] - b[0])],
        at(a, from),
        at(a, to),
        at(b, to),
        at(b, from),
        layer,
      );
    }
  }
  /** Nonoverlapping top annulus between nested contours with equal topology. */
  ring(
    id: string,
    role: Feature,
    paint: Paint | ((edge: number) => Paint),
    outer: Loop,
    inner: Loop,
    y: number,
    layer: Layer = "both",
  ) {
    if (outer.length !== inner.length) throw RangeError("Ring tessellation mismatch");
    for (let i = 0; i < outer.length; i++) {
      const j = (i + 1) % outer.length;
      this.skin(
        id,
        role,
        typeof paint === "string" ? paint : paint(i),
        up,
        at(required(outer[i]), y),
        at(required(outer[j]), y),
        at(required(inner[j]), y),
        at(required(inner[i]), y),
        layer,
      );
    }
  }
  /** Standard Facets sizing/writing passes share recipes, never detached
   * buffers. No per-lamp draw. Semantic ranges outlive material grouping. */
  render(draw: () => void): GalleryMesh[] {
    const c = this.p.c;
    const rgb: Record<Paint, number> = {
      plate: c.plateTint,
      brushed: c.plateTint,
      seam: c.frameTint,
      frame: c.frameTint,
      rail: c.plateTint,
      inset: c.frameTint,
      ochre: c.inlayTint,
      blue: c.laneTint,
      white: c.lampTint,
      marker: c.lampTint,
    };
    const gain: Record<Paint, number> = {
      plate: 1,
      brushed: 0.91,
      seam: 0.34,
      frame: 1,
      rail: 0.78,
      inset: 1.32,
      ochre: 1,
      blue: 1,
      white: 1,
      marker: 0.96,
    };
    return super
      .build(() => {
        draw();
        this.counting = false;
      })
      .map((b) => {
        const paint = b.id.slice(5) as Paint,
          t = rgb[paint];
        const lit = finishes[paint] === "diffuser";
        const v = (n: number) => Math.min(1, (((t >> n) & 255) * gain[paint]) / 255);
        return {
          part: "deck",
          material: sym("finish." + paint),
          color: [v(16), v(8), v(0)],
          positions: b.positions,
          normals: b.normals,
          indices: b.indices,
          surfaces: b.surfaces.map((s) => ({ ...s, part: required(this.coatings.get(s.slot)) })),
          metallic: lit ? 0 : paint === "seam" ? 0.07 : 0.43,
          roughness: lit ? 0.19 : 0.88 - 0.58 * c.deckGloss,
          ...(lit
            ? { emission: paint === "marker" ? 0.74 : paint === "blue" ? 1.12 : 1.63 }
            : { weathering: 0.17, clearFinish: c.deckGloss * 0.28 }),
        };
      });
  }
}
export const at = (p: Point, y: number): Vec3 => [p[0], y, p[1]];
export const rect = (x0: number, x1: number, z0: number, z1: number): Loop => [
  [x0, z0],
  [x1, z0],
  [x1, z1],
  [x0, z1],
];
/** Two semicircles plus straight tangents, with no repeated vertices at a
 * circular limit. This profile is fixed for contacts and all joining edges. */
export function track(x: number, z0: number, z1: number, r: number, half = 20): Loop {
  const loop: Point[] = [];
  for (let i = 0; i < 2 * half; i++) {
    const a = (Math.PI * i) / half;
    if (i === half && z0 !== z1) loop.push([x - r, z1]);
    loop.push([x + r * Math.cos(a), (i < half ? z1 : z0) + r * Math.sin(a)]);
  }
  if (z0 !== z1) loop.push([x + r, z0]);
  return loop;
}

/** Fail a malformed topology at source, before emitting undefined positions
 * or a range with no surface binding into a shared worker buffer. */
export function required<T>(value: T | undefined): T {
  if (value === undefined) throw RangeError("Unresolved deck topology");
  return value;
}
