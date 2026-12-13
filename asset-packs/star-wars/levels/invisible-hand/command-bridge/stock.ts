import type { AssetPart, GalleryMesh, SurfaceSlot } from "@scenurgy/asset-sdk";
import { parseSymbol, type Vec3 } from "@scenurgy/contracts";
import { Facets } from "../../../shared/facets";
import { fixed } from "../../shared/assembly";
import type { BridgeLod } from "./controls";
import type { BridgePlan } from "./plan";
import { local, key, stock, need, type Role, type Finish } from "./identity";

export const up: Vec3 = [0, 1, 0],
  down: Vec3 = [0, -1, 0],
  front: Vec3 = [0, 0, 1],
  right: Vec3 = [1, 0, 0];
/** Vector arithmetic is in room metres. The local cross product is right handed. */
export const add = (a: Vec3, b: Vec3, k = 1): Vec3 => [
  a[0] + b[0] * k,
  a[1] + b[1] * k,
  a[2] + b[2] * k,
];
export const diff = (a: Vec3, b: Vec3) => add(a, b, -1);
export const along = (a: Vec3, b: Vec3, k: number) => add(a, diff(b, a), k);
const dot = (a: Vec3, b: Vec3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a: Vec3, b: Vec3): Vec3 => [
  a[1] * b[2] - a[2] * b[1],
  a[2] * b[0] - a[0] * b[2],
  a[0] * b[1] - a[1] * b[0],
];
const unit = (a: Vec3): Vec3 => {
  const n = Math.hypot(...a);
  if (!(n > 1e-7)) throw RangeError("Collapsed bridge frame");
  return [a[0] / n, a[1] / n, a[2] / n];
};
/** @param p - Admitted colours and independent optical controls. The matte
 * deck keeps some ambient fill so an enclosed preview works without IBL.
 * Pigment-relative fill is NOT a dynamically shadowed light source. */
function palette({ c }: BridgePlan) {
  const paint = (v: number, k = 1, metal = 0.32, roughness = c.roughness, emission = c.bounce) => {
    const ch = (shift: number) => Math.min(1, (((v >>> shift) & 255) / 255) * k);
    return { color: [ch(16), ch(8), ch(0)] as Vec3, metallic: metal, roughness, emission };
  };
  return {
    shell: paint(c.paint),
    rib: paint(c.iron, 1.07, 0.45),
    silver: paint(c.lightMetal, 1.02, 0.5, 0.39),
    roof: paint(c.cap, 1, 0.24),
    deck: paint(c.paving, 1, 0.28),
    inlay: paint(c.paving, 0.59, 0.33),
    dark: paint(c.iron, 0.42, 0.34, 0.62),
    groove: paint(c.iron, 0.21, 0.2, 0.77),
    film: paint(c.guide, 1, 0, 0.3, c.glow * 0.83),
    beam: paint(c.light, 1, 0, 0.25, c.glow * 1.26),
    amber: paint(c.signal, 1, 0, 0.29, c.glow * 1.1),
    glass: { ...paint(c.tint, 1, 0, 0.36, 0), opacity: c.opacity },
  } satisfies Record<Finish, unknown>;
}
/** A small, build-local isotropic swatch shared across all metal draws.
 * UVs are explicit and separate from position; far LOD needs no map.
 * Hashing a texel index makes grime independent of traversal order. */
function grain(p: BridgePlan, lod: BridgeLod) {
  const n = lod === 0 ? 128 : 64;
  const rgba = new Uint8Array(4 * n * n);
  for (let k = 0; k < n * n; k++) {
    const h = Math.imul((k + p.c.seed) ^ 0x178c5, 0x9e3779b1);
    const tone = 255 - Math.round((6 + ((h >>> 23) % 43) + ((h >>> 20) % 19)) * p.c.wear);
    rgba[4 * k] = rgba[4 * k + 1] = rgba[4 * k + 2] = tone;
    rgba[4 * k + 3] = 255;
  }
  return (points: Float32Array, normals: Float32Array) => {
    const uv = new Float32Array((points.length / 3) * 2);
    for (let i = 0; i < points.length; i += 3) {
      // Project on the dominant plane of each face. One material swatch
      // covers the hull and deck. 0.62 allows z/depth up to +0.7 at full
      // visor flare with spare atlas margin for exposed hardware. No clamps.
      const x = (points[i] ?? NaN) / p.c.width,
        y = (points[i + 1] ?? NaN) / p.c.height,
        z = (points[i + 2] ?? NaN) / p.c.depth;
      const j = (i / 3) * 2;
      uv[j] = 0.5 + 0.62 * (Math.abs(normals[i] ?? 0) > 0.71 ? z : x);
      // A lower watch floor can sit as much as 1.59 m below the aft
      // datum including the keel. Preserve the old mapping to −10% of hull height;
      // compress just the submerged part rather than clipping its texels.
      uv[j + 1] =
        0.5 +
        0.62 * (Math.abs(normals[i + 1] ?? 0) > 0.71 ? z : Math.max(y, 0.75 * y - 0.025) - 0.5);
    }
    return { uv, rgba, width: n, height: n };
  };
}
/** Semantic geometry writer. Surface owner, brush and collision participation
 * are recorded at fabrication, never reconstructed from colour or triangle
 * order. The shared Facets allocator reserves an exact buffer per finish. */
export class Yard extends Facets<BridgePlan, Finish> {
  /** Flat, LOD-invariant structural triangles in ship metres. */
  readonly contact: number[] = [];
  readonly parts: AssetPart[] = [{ id: local("bridge"), type: key("part.room"), pose: fixed }];
  readonly slots: SurfaceSlot[] = [];
  private readonly ids = new Map<string, { role: Role; at: Vec3 }>([
    ["bridge", { role: "room", at: fixed.position }],
  ]);
  private readonly slotsByName = new Map<string, string>();
  private sizing = true;
  /** @param p - One plan shared by all fitted components. @param lod - One requested level. */
  constructor(
    readonly p: BridgePlan,
    readonly lod: BridgeLod,
  ) {
    super("bridge", p, lod, 1);
  }
  /** @param id - Stable occurrence path. @param role - Addressable function.
   * @param at - Local datum in metres, resolved relative to the closest
   * real parent. Child frames inherit axes, not translations. */
  name(id: string, role: Role, at: Vec3) {
    if (!this.sizing) return;
    const previous = this.ids.get(id);
    if (previous) {
      if (previous.role !== role) throw RangeError("Conflicting bridge roles: " + id);
      return;
    }
    let parent = id;
    do {
      parent = parent.slice(0, parent.lastIndexOf("."));
    } while (!this.ids.has(parent) && parent.includes("."));
    const base = need(this.ids.get(parent));
    this.parts.push({
      id: local(id),
      type: key("part." + role),
      parent: local(parent),
      pose: { ...fixed, position: diff(at, base.at) },
    });
    this.ids.set(id, { role, at });
  }
  /** @param id - Visible component. @param role - SDK semantic type.
   * @param paint - Finish/substance. @param normal - Exterior hemisphere.
   * @param ring - Convex perimeter. @param solid - Include structural faces
   * in the collider. Normal sign is matched independently on every triangle
   * so mirrored skins share the same collision orientation as their draws. */
  skin(id: string, role: Role, paint: Finish, normal: Vec3, ring: readonly Vec3[], solid = false) {
    const a = need(ring[0]),
      b = need(ring[1]),
      c = need(ring[2]);
    if (this.sizing) {
      this.name(id, role, along(a, c, 0.5));
      const slot = id + "." + paint;
      if (!this.slotsByName.has(slot)) {
        this.slotsByName.set(slot, id);
        this.slots.push({
          id: local(slot),
          part: local(id),
          appearance: key("finish." + paint),
          substance: parseSymbol("star-wars:" + stock[paint], ""),
          optical:
            paint === "glass"
              ? { kind: "transmissive", transmittance: 1 - this.p.c.opacity }
              : { kind: "opaque" },
        });
      }
      if (solid)
        for (let i = 2; i < ring.length; i++) {
          const q = need(ring[i - 1]),
            r = need(ring[i]),
            rev = dot(cross(diff(q, a), diff(r, a)), normal) < 0;
          this.contact.push(...a, ...(rev ? r : q), ...(rev ? q : r));
        }
    }
    this.owner = id;
    if (ring.length <= 4) this.face(paint, normal, a, b, c, ring[3]);
    else
      for (let i = 2; i < ring.length; i++)
        this.face(paint, normal, a, need(ring[i - 1]), need(ring[i]));
  }
  /** @param a - Start centre. @param b - End centre. @param w - Cross width.
   * @param depth - Thickness along the preferred exposure normal.
   * The binormal of the tangent and the face normal is the section width.
   * Re-cross it to restore a square section even on inclined glazing bars. */
  bar(
    id: string,
    role: Role,
    paint: Finish,
    a: Vec3,
    b: Vec3,
    w: number,
    depth: number,
    out: Vec3,
    solid = false,
  ) {
    const t = unit(diff(b, a)),
      u = unit(cross(t, out)),
      v = cross(u, t);
    const at = (point: Vec3, i: number, j: number) =>
      add(add(point, u, (i * w) / 2), v, (j * depth) / 2);
    const side = (point: Vec3) =>
      [at(point, -1, -1), at(point, 1, -1), at(point, 1, 1), at(point, -1, 1)] as const;
    const A = side(a),
      B = side(b),
      m = along(a, b, 0.5);
    this.name(id, role, m);
    this.skin(id, role, paint, diff(a, b), A, solid);
    this.skin(id, role, paint, t, B, solid);
    for (let i = 0; i < 4; i++) {
      const j = (i + 1) % 4,
        x = need(A[i]),
        y = need(A[j]);
      this.skin(id, role, paint, diff(along(x, y, 0.5), m), [x, y, need(B[j]), need(B[i])], solid);
    }
  }
  /** @param emit - Pure drawing pass. @returns Batched Gallery meshes with
   * exact optical owners, explicit metal texture coordinates and PBR data. */
  pour(emit: () => void): GalleryMesh[] {
    const paints = palette(this.p),
      texture = this.lod < 2 && this.p.c.wear > 0 ? grain(this.p, this.lod) : undefined;
    return this.build(() => {
      emit();
      this.sizing = false;
    }).map((b) => {
      const f = b.id.slice("bridge.".length) as Finish;
      const n = need(b.normals);
      return {
        part: "bridge",
        material: key("finish." + f),
        ...paints[f],
        positions: b.positions,
        normals: n,
        indices: b.indices,
        ...(texture && stock[f] === "alloy" ? { surfaceMap: texture(b.positions, n) } : {}),
        surfaces: b.surfaces.map((s) => ({ ...s, part: need(this.slotsByName.get(s.slot)) })),
      };
    });
  }
}
