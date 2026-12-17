import type {
  AssetConstruction, AssetPart, GalleryGeometryQuality as Tier, GeometryBatch, SurfaceRange, SurfaceSlot,
} from "@scenurgy/asset-sdk";
import type { LocalId } from "@scenurgy/contracts";
import { local, playSubstances, symbol, transmission } from "../workshop/controls";
import { Fixture } from "../workshop/fixture";
import { pose, type Level, type V } from "../workshop/section";

/** Additional vocabulary belongs only to the edition that actually builds this ride. */
export const bumperRoles = ["track", "bumper", "chassis", "body-shell", "roof-panel", "loading-apron", "marquee-letter"] as const;
export const bumperSubstances = {
  ...playSubstances,
  canvas: "fibre",
  canvasBand: "fibre",
  navy: "coating",
  oxblood: "coating",
  ivory: "coating",
} as const;
export type Stock = keyof typeof bumperSubstances;
type Role = (typeof bumperRoles)[number] | "marking" | "rafter";
export type Profile = Readonly<{ x: number; z: number }>;

/** Convex rounded rectangle in the asset XZ plane. Adjacent quarter arcs
 * share a straight tangent, not a duplicated closing coordinate. */
export function contour(x: number, z: number, r: number, steps: number): Profile[] {
  const output: Profile[] = [];
  for (let corner = 0; corner < 4; corner++) {
    const start = corner * Math.PI / 2;
    const sx = corner === 0 || corner === 3 ? 1 : -1;
    const sz = corner <= 1 ? 1 : -1;
    for (let j = 0; j <= steps; j++) {
      const a = start + j * Math.PI / (2 * steps);
      output.push({ x: sx * (x - r) + r * Math.cos(a), z: sz * (z - r) + r * Math.sin(a) });
    }
  }
  return output;
}

/** Local car pose; angles are around +Y and the reference nose points +Z. */
export function turnPoint(at: V, yaw: number, x: number, y: number, z: number): V {
  const c = Math.cos(yaw), s = Math.sin(yaw);
  return [at[0] + x * c + z * s, at[1] + y, at[2] - x * s + z * c];
}
const count = (r: readonly V[]) => r.length;

/** One draw per material, with actual primitive partitions for picking.
 * The hatch opening, tread perimeter and shell do not borrow an opaque box. */
export class SkinDraw {
  private readonly positions: number[] = [];
  private readonly normals: number[] = [];
  private readonly faces: number[] = [];
  private readonly surfaces: SurfaceRange[] = [];

  /** Append one positioned facet, winding it against its named outside.
   * Each triangle owns its three positions for sharp panel seams. */
  tri(a: V, b: V, c: V, outside: V) {
    const u = [b[0] - a[0], b[1] - a[1], b[2] - a[2]] as const;
    const v = [c[0] - a[0], c[1] - a[1], c[2] - a[2]] as const;
    const n = [u[1]*v[2] - u[2]*v[1], u[2]*v[0] - u[0]*v[2], u[0]*v[1] - u[1]*v[0]] as const;
    const len = Math.hypot(...n);
    if (len < 1e-9) return;
    const sign = n[0]*outside[0] + n[1]*outside[1] + n[2]*outside[2] < 0 ? -1 : 1;
    const start = this.positions.length / 3;
    for (const p of sign === 1 ? [a,b,c] : [a,c,b]) {
      this.positions.push(...p);
      this.normals.push(sign*n[0]/len, sign*n[1]/len, sign*n[2]/len);
    }
    this.faces.push(start, start + 1, start + 2);
  }

  /** Triangulate a quad without changing its named side. */
  quad(a: V, b: V, c: V, d: V, outside: V) {
    this.tri(a,b,c,outside);
    this.tri(a,c,d,outside);
  }

  /** Bridge corresponding ring stations. A vertical outer skirt faces away
   * from its centre; a sloping shoulder faces up into daylight. */
  strip(a: readonly V[], b: readonly V[], at: V, face: "outer" | "inner" | "up") {
    if (a.length !== b.length) throw Error("Profile stations disagree");
    for (let i = 0; i < a.length; i++) {
      const j = (i + 1) % a.length;
      const l = a[i]!, r = a[j]!, v = b[i]!, w = b[j]!;
      const side = face === "inner" ? -1 : 1;
      const outward: V = face === "up" ? [0, 1, 0] :
        [side * ((l[0] + r[0]) * .5 - at[0]), 0, side * ((l[2] + r[2]) * .5 - at[2])];
      this.quad(l,r,w,v,outward);
    }
  }

  /** Close a planar convex ring by a central fan. No arbitrary fill through
   * a cut-out: call strip for a rim that must stay open. */
  cap(ring: readonly V[], centre: V, up = true) {
    for (let i = 0; i < count(ring); i++)
      this.tri(centre, ring[i]!, ring[(i + 1) % ring.length]!, [0, up ? 1 : -1, 0]);
  }

  /** Reserve only the emitted range, not a synthetic collision/visual label. */
  add(id: LocalId, emit: () => void) {
    const firstIndex = this.faces.length;
    emit();
    const indexCount = this.faces.length - firstIndex;
    if (!indexCount) throw Error("Empty bumper arena part " + id);
    this.surfaces.push({ slot: id, firstIndex, indexCount });
  }

  /** Material charge uses a typed stream with deterministic width and metres. */
  finish(stock: Stock): GeometryBatch {
    const Index = this.positions.length / 3 > 65536 ? Uint32Array : Uint16Array;
    return {
      id: local("cladding." + stock),
      positions: Float32Array.from(this.positions), normals: Float32Array.from(this.normals),
      indices: Index.from(this.faces), surfaces: this.surfaces,
      mapping: { kind: "triplanar", metresPerUnit: .66 },
    };
  }
}

type Surface = Readonly<{
  id: LocalId;
  parent: string;
  role: Role;
  stock: Stock;
  at: V;
  last: Level;
  estimate: (level: Level) => number;
  faces: (draw: SkinDraw, level: Level) => void;
}>;

/** Shared workshop still handles posts and paddles. This fixture supplies
 * only the arenas' hollow and smoothly curved cladding, with bounded costs. */
export class ArenaFixture extends Fixture {
  private readonly skins: Surface[] = [];
  constructor(private readonly limits: Readonly<{ min: V; max: V }>) { super(); }

  /** Register immutable native surface intent; triangle estimate is an upper
   * bound which the same constructor shape determines at every LOD. */
  skin(
    path: string, role: Role, stock: Stock, at: V, last: Level,
    estimate: Surface["estimate"], faces: Surface["faces"],
  ) {
    const parent = path.split(".")[0];
    if (!parent || parent === path) throw Error("Unparented arena skin");
    this.skins.push({ id: local(path), role, stock, at, last, estimate, faces, parent });
  }

  override describe(id: string, kg: number, inspection = false): AssetConstruction {
    const base = super.describe(id, kg, inspection);
    const parts: AssetPart[] = [...base.parts], slots: SurfaceSlot[] = [...base.slots];
    const parents = new Set(parts.map((part) => part.id));
    for (const s of this.skins) {
      const parent = local("group." + s.parent);
      if (!parents.has(parent)) {
        parents.add(parent);
        parts.push({ id: parent, parent: local("fixture"), type: symbol("part.assembly"), pose: pose([0,0,0]) });
      }
      parts.push({ id: s.id, parent, type: symbol("part." + s.role), pose: pose(s.at) });
      const t = s.stock in playSubstances
        ? transmission(s.stock as keyof typeof playSubstances)
        : 0;
      slots.push({
        id: s.id, part: s.id, appearance: symbol("finish." + s.stock), substance: symbol("substance." + bumperSubstances[s.stock]),
        optical: t ? { kind: "transmissive", transmittance: t } : { kind: "opaque" },
      });
    }
    const min = [0, 1, 2].map((axis) => Math.min(base.bounds.min[axis]!, this.limits.min[axis]!)) as unknown as V;
    const max = [0, 1, 2].map((axis) => Math.max(base.bounds.max[axis]!, this.limits.max[axis]!)) as unknown as V;
    const contain = Math.hypot(max[0]-min[0], max[1]-min[1], max[2]-min[2]);
    return {
      ...base, parts, slots, bounds: { min, max },
      lods: base.lods.map((d) => {
        const level = d.level as Level;
        const live = this.skins.filter((s) => s.last >= level);
        const tris = live.reduce((n, s) => n + s.estimate(level), 0);
        return {
          ...d, deviation: level ? contain : 0, exactParts:[...d.exactParts, ...live.map(s=>s.id)],
          maxTriangles: inspection && level === 0 ? 50_000 : d.maxTriangles + tris,
          // Three fresh XYZ+normal vertices (72 B) + at most 3 x u32 index (12 B).
          maxBytes: d.maxBytes + 84 * tris,
        };
      }),
    };
  }

  override inspectionTier(tier: Tier, limit: number): Tier {
    return super.inspectionTier(tier, limit - this.skins.reduce((n, s) => n + s.estimate(0), 0));
  }

  override build(level: Level, signal: AbortSignal, tier: Tier = "standard") {
    const batches = new Map<Stock, SkinDraw>();
    for (const s of this.skins) {
      if (s.last < level) continue;
      signal.throwIfAborted();
      const draw = batches.get(s.stock) ?? new SkinDraw();
      draw.add(s.id, () => s.faces(draw, level));
      batches.set(s.stock, draw);
    }
    return [...super.build(level, signal, tier), ...Array.from(batches, ([key, draw]) => draw.finish(key))];
  }
}
