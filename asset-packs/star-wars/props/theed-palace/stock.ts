import type {
  AssetBounds,
  AssetConstruction,
  AssetPart,
  AttachmentPort,
  ColliderRecipe,
  LocalPose,
  SupportPort,
  SurfaceSlot,
} from "@scenurgy/asset-sdk";
import { parseLocalId, type LocalId, type Vec3 } from "@scenurgy/contracts";
import { Facets } from "../../shared/facets";
import { symbol, palaceType, type PalaceProp, type Role, type Finish } from "./identity";
import { mapProfile, type Profile } from "./profiles";

export type Detail = 0 | 1 | 2;
export const levels = [0, 1, 2] as const;
const axes = [0, 1, 2] as const;
const local = (s: string) => parseLocalId(s, "/palace");
const pose = (position: Vec3 = [0, 0, 0]): LocalPose => ({ position, rotation: [0, 0, 0, 1] });
/** @param list - Ordered nonempty perimeter. @param i - Nonnegative index.
 * @returns Corresponding point, wrapping once across a meridian seam. */
function point(list: readonly Vec3[], i: number) {
  const v = list[i % list.length];
  if (!v) throw Error("Empty palace contour");
  return v;
}
/** @param v - A planar convex contour. @returns A strict interior sample. */
function centre(v: readonly Vec3[]): Vec3 {
  let x = 0,
    y = 0,
    z = 0;
  for (const p of v) {
    x += p[0];
    y += p[1];
    z += p[2];
  }
  return [x / v.length, y / v.length, z / v.length];
}
const delta = (a: Vec3, b: Vec3): Vec3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
/** @param profiles - Full-resolution sections; coarse levels take real subsets.
 * @returns A metre envelope independent of omitted trim or station decimation. */
function bounds(profiles: readonly Profile[]): AssetBounds {
  const min: [number, number, number] = [Infinity, Infinity, Infinity],
    max: [number, number, number] = [-Infinity, -Infinity, -Infinity];
  for (const p of profiles)
    for (const row of p.rows)
      for (const v of row)
        for (const k of axes) {
          min[k] = Math.min(min[k], v[k]);
          max[k] = Math.max(max[k], v[k]);
        }
  return { min, max };
}
/** Each piece owns one optical surface. Repeated pieces deliberately never
 * share slot identities, even if the dictionary assigns identical coatings. */
interface Stock extends Profile {
  readonly part: LocalId;
  readonly finish: Finish;
  readonly last: Detail;
}
/** One stride per reducible dimension. Keep a minimum of four quadrants on
 * turned parts; curved endpoints are retained even on odd-length profiles. */
function sampling(profile: Profile, level: Detail) {
  const n = profile.rows[0]?.length ?? 0;
  const around = profile.round ? Math.min(1 << level, n / 4) : 1;
  const step = profile.crown ? 1 << level : 1;
  // A crown consists of the lower two corners followed by the separate
  // inclusive arc. Preserve both springings rather than indexing past them.
  const index = (i: number) => (profile.crown && i >= 2 ? 2 + (i - 2) * step : i * around);
  const sides = profile.crown ? 3 + (n - 3) / step : n / around;
  const down = profile.bend ? 1 << level : 1;
  return { index, down, n: sides, intervals: Math.ceil((profile.rows.length - 1) / down) };
}
/** Fixed-index, two-pass shared batch writer. The centre line used for
 * orientation is *local to one strip*, so even a bent desk with an open
 * concavity gets correctly wound inner and outer walls. */
class Writer extends Facets<readonly Stock[], Finish> {
  /** @param p - One shaped piece. @param lod - Requested tessellation. */
  carve(p: Stock, lod: Detail) {
    this.owner = p.part;
    const { index, down, n, intervals } = sampling(p, lod);
    const row = (i: number) => {
      const r = p.rows[Math.min(p.rows.length - 1, i * down)];
      if (!r) throw Error("Missing palace station");
      return r;
    };
    for (let j = 0; j < intervals; j++) {
      const a = row(j),
        b = row(j + 1),
        ca = centre(a),
        cb = centre(b);
      for (let i = 0; i < n; i++) {
        const u = point(a, index(i)),
          v = point(a, index((i + 1) % n)),
          w = point(b, index((i + 1) % n)),
          x = point(b, index(i));
        this.face(p.finish, delta(centre([u, v, w, x]), centre([ca, cb])), u, v, w, x);
      }
    }
    // The same convex profile can be used in any orientation. Use its next
    // neighbour to find the exterior instead of assuming a vertical axis.
    for (const j of [0, intervals]) {
      const r = row(j),
        c = centre(r),
        normal = delta(c, centre(row(j === 0 ? 1 : j - 1)));
      if (n === 4)
        this.face(
          p.finish,
          normal,
          point(r, 0),
          point(r, index(1)),
          point(r, index(2)),
          point(r, index(3)),
        );
      else
        for (let i = 0; i < n; i++)
          this.face(p.finish, normal, c, point(r, index(i)), point(r, index((i + 1) % n)));
    }
  }
}

/** Stable optional features and permanent collision/support owners. */
export interface Options {
  /** Last visible LOD, default far. */ readonly last?: Detail;
  /** Add a static box at this part's measured bounds. */ readonly solid?: boolean;
  /** Exact normalized load point on the floor, with load share in kg. */
  readonly foot?: readonly [number, number, number];
}
const substances: Record<Finish, string> = {
  stone: "marble",
  trim: "bronze",
  glow: "opal",
  dark: "wood",
  cloth: "velvet",
  seam: "velvet",
};
/** @param kind - A wall fixture mates at the backing plate, all others at deck centre.
 * @returns A fresh right-handed frame, +Z toward the viewer and +Y up. */
export function palaceMount(kind: PalaceProp): AttachmentPort {
  const wall = kind === "sconce";
  return {
    id: local(wall ? "wall" : "floor"),
    part: local(kind),
    pose: pose(),
    contract: symbol(wall ? "wallMount" : "floorMount"),
    version: 1,
    tolerance: 0.001,
    required: true,
  };
}
/** Per-assignment cut list. Dimensions multiply normalized profiles only once.
 * No index buffer, Babylon resource or alternate LOD is allocated at prepare. */
export class Workshop {
  private readonly items: Stock[] = [];
  private readonly slots: SurfaceSlot[] = [];
  private readonly parts: AssetPart[];
  private readonly colliders: ColliderRecipe[] = [];
  private readonly supports: SupportPort[] = [];
  /** @param kind - Standalone root. @param size - Width, height and depth in metres. */
  constructor(
    readonly kind: PalaceProp,
    private readonly size: Vec3,
  ) {
    this.parts = [{ id: local(kind), type: palaceType(kind), pose: pose() }];
  }
  /** @param name - Stable occurrence. @param role - Pick classification.
   * @param finish - Surface recipe. @param shape - Local normalized cut.
   * @param options - Omission and physical policy, never inferred from colour. */
  add(name: string, role: Role, finish: Finish, shape: Profile, options: Options = {}) {
    const part = local(this.kind + "." + name);
    const [w, h, d] = this.size;
    const profile = mapProfile(shape, ([x, y, z]) => [x * w, y * h, z * d]);
    const box = bounds([profile]),
      middle = centre([box.min, box.max]);
    this.parts.push({
      id: part,
      parent: local(this.kind),
      type: symbol("part." + role),
      pose: pose(middle),
    });
    this.items.push({ ...profile, part, finish, last: options.last ?? 2 });
    this.slots.push({
      id: local(part + "." + finish),
      part,
      appearance: symbol("finish." + finish),
      substance: symbol(substances[finish]),
      optical: { kind: "opaque" },
    });
    if (options.solid) {
      // A single bounding box across a horseshoe would fill the recess
      // with an invisible wall. Bound each short curved section instead;
      // these boxes are measured once and retained at every rendering LOD.
      const stride = profile.bend ? 4 : profile.rows.length - 1;
      for (let i = 0; i < profile.rows.length - 1; i += stride) {
        const b = profile.bend ? bounds([{ rows: profile.rows.slice(i, i + stride + 1) }]) : box;
        this.colliders.push({
          id: profile.bend ? local(part + ".span" + String(i)) : part,
          part,
          response: "solid",
          pose: pose(delta(centre([b.min, b.max]), middle)),
          shape: { kind: "box", size: delta(b.max, b.min) },
        });
      }
    }
    if (options.foot) {
      const [x, z, kg] = options.foot;
      this.supports.push({
        ...palaceMount(this.kind),
        id: local(part + ".contact"),
        part,
        mode: "requiresSupport",
        loadNewtons: kg * 9.81,
        pose: pose(delta([x * w, 0, z * d], middle)),
      });
    }
  }
  /** @returns The common construction. Each quad has two triangles, plus
   * two convex caps. Seventy-eight bytes bounds a fully split triangle
   * (3 XYZ positions, 3 normals, 3 uint16 indices). */
  describe(): AssetConstruction {
    const mount = palaceMount(this.kind);
    const ports = [mount.id, ...this.supports.map((s) => s.id)];
    return {
      schemaVersion: 1,
      accuracy: "conservative",
      bounds: bounds(this.items),
      parts: this.parts,
      slots: this.slots,
      attachments: [mount],
      supports: this.supports,
      body: { kind: "static" },
      colliders: this.colliders,
      fracture: { kind: "none", reason: symbol("staticProp") },
      lods: levels.map((level) => {
        const exactParts: LocalId[] = [];
        let maxTriangles = 0;
        for (const item of this.items)
          if (level <= item.last) {
            const { n, intervals } = sampling(item, level);
            maxTriangles += 2 * (n * intervals + (n === 4 ? 2 : n));
            exactParts.push(item.part);
          }
        return {
          level,
          exactParts,
          maxTriangles,
          maxBytes: maxTriangles * 78,
          ports,
          deviation: ([0, 0.045, 0.12] as const)[level] * Math.max(...this.size),
        };
      }),
    };
  }
  /** @param level - One requested representation. @param signal - Worker fence.
   * @returns Per-finish transfer buffers with exact optical index ownership. */
  build(level: Detail, signal?: AbortSignal) {
    if (!levels.includes(level)) throw RangeError("Invalid palace LOD");
    return new Writer(this.kind, this.items, level, 1).build((writer) => {
      for (const p of this.items)
        if (level <= p.last) {
          signal?.throwIfAborted();
          writer.carve(p, level);
        }
    });
  }
}
