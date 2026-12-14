import { parseLocalId, type DurableId, type Vec3 } from "@scenurgy/contracts";
import type { GeometryBatch, SurfaceRange } from "@scenurgy/asset-sdk";
import {
  hasCurvedChordFootprint,
  type CurveCut,
  type CurvedStripSource,
} from "@scenurgy/generation/routes/curved-strip";
import type { HorizontalPatch, RouteMesh } from "@scenurgy/generation/routes/mesh";

export type CurveBedLod = 0 | 1 | 2;
/** Fixed surface and support envelope, not claims about any old soil. */
export interface CurveBedProfile {
  readonly frame: DurableId;
  readonly id: DurableId;
  /** Actual nominal bottom section of native slab at each station, in Float32 metres. */
  readonly soffit: readonly CurveCut[];
  readonly bedM: number;
}
export interface CurveBedStock extends CurvedStripSource {
  readonly level: CurveBedLod;
  readonly geometry: readonly [GeometryBatch];
  readonly collision: readonly [RouteMesh];
}
type Slot = "seat" | "sole" | "wall.left" | "wall.right" | "abutment";
type Panel = { readonly slot: Slot; readonly corners: readonly [Vec3, Vec3, Vec3, Vec3] };
export type Tri = readonly [Vec3, Vec3, Vec3];

const names = {
  seat: parseLocalId("seat", ""),
  sole: parseLocalId("sole", ""),
  "wall.left": parseLocalId("wall.left", ""),
  "wall.right": parseLocalId("wall.right", ""),
  abutment: parseLocalId("abutment", ""),
};
/** Retaining height cap from native seat to original soil, in metres. */
const maxHeight = 6;
const minHeight = 0.125;

/** @param input - Proposed fit. @returns Admitted flat contact envelope encompassing all true
 * soffit projections; the outward 125 mm grid is for conservative land queries only. */
export function curveBearingWindow(input: CurveBedProfile): HorizontalPatch | undefined {
  const { frame, id, soffit, bedM } = input;
  if (
    !frame ||
    !id ||
    !Number.isFinite(bedM) ||
    Math.abs(bedM) > 64 ||
    bedM !== Math.fround(bedM) ||
    !hasCurvedChordFootprint(soffit) ||
    soffit.some((c) => c[0][1] - bedM < minHeight || c[0][1] - bedM > maxHeight)
  )
    return;
  const p = soffit.flat();
  const lo = (axis: 0 | 2) => Math.floor(8 * Math.min(...p.map((v) => v[axis]))) / 8;
  const hi = (axis: 0 | 2) => Math.ceil(8 * Math.max(...p.map((v) => v[axis]))) / 8;
  const window = { x0: lo(0), x1: hi(0), z0: lo(2), z1: hi(2) };
  return window.x1 - window.x0 <= 64 && window.z1 - window.z0 <= 64 ? window : undefined;
}

/** @param profile - Admitted exact curve and bed. @param level - Visual density tier.
 * @returns Each exterior face once; the defined native wearing-course diagonal is
 * also the seat diagonal. Side detail adds no structure or projected obstructions. */
export function retainingPanels(profile: CurveBedProfile, level: CurveBedLod): Panel[] {
  const { soffit, bedM } = profile;
  const list: Panel[] = [];
  const floor = ([x, , z]: Vec3): Vec3 => [x, bedM, z];
  const lift = ([x, y, z]: Vec3, t: number): Vec3 => [x, Math.fround(bedM + t * (y - bedM)), z];
  const sectionCount = 3 - level;
  const add = (slot: Slot, corners: Panel["corners"]) => list.push({ slot, corners });
  for (let i = 1; i < soffit.length; i++) {
    const a = soffit[i - 1],
      b = soffit[i];
    if (!a || !b) throw Error("Incomplete curved retaining station");
    const [l0, r0] = a,
      [l1, r1] = b;
    add("seat", [l0, l1, r1, r0]); // Same diagonal as the actual underside, opposite winding.
    add("sole", [floor(l0), floor(r0), floor(r1), floor(l1)]);
    for (let k = 0; k < sectionCount; k++) {
      const from = k / sectionCount,
        to = (k + 1) / sectionCount;
      add("wall.left", [lift(l0, from), lift(l1, from), lift(l1, to), lift(l0, to)]);
      add("wall.right", [lift(r0, from), lift(r0, to), lift(r1, to), lift(r1, from)]);
      if (i === 1) add("abutment", [lift(l0, from), lift(l0, to), lift(r0, to), lift(r0, from)]);
      if (i === soffit.length - 1)
        add("abutment", [lift(l1, from), lift(r1, from), lift(r1, to), lift(l1, to)]);
    }
  }
  return list;
}

/** @param panel - Outward corners. @param native - Native walls/sole use a different
 * planar diagonal. The generally non-coplanar seat may not choose another one. */
export function retainingTriangles(
  { corners: [a, b, c, d], slot }: Panel,
  native: boolean,
): readonly [Tri, Tri] {
  return native && slot !== "seat"
    ? [
        [a, b, d],
        [b, c, d],
      ]
    : [
        [a, b, c],
        [a, c, d],
      ];
}

/** @param t - Outward oriented facet. @returns The normal of the actual packed triangle. */
function normal([a, b, c]: Tri): Vec3 {
  const x = b[0] - a[0],
    y = b[1] - a[1],
    z = b[2] - a[2],
    u = c[0] - a[0],
    v = c[1] - a[1],
    w = c[2] - a[2];
  const n = [y * w - z * v, z * u - x * w, x * v - y * u] as const;
  const d = Math.hypot(...n);
  if (!(d > 0)) throw RangeError("Collapsed curved retaining face");
  return [n[0] / d, n[1] / d, n[2] / d];
}

/** @param profile - Fixed candidate stock. @param level - Visual retaining tiers.
 * @returns An independent draw and native slice; neither is itself support permission. */
export function buildCurveRetainingBed(
  profile: CurveBedProfile,
  level: CurveBedLod,
): CurveBedStock {
  if (!curveBearingWindow(profile) || ![0, 1, 2].includes(level))
    throw RangeError("Unsupported curve retaining stock");
  const visual = retainingPanels(profile, level);
  const surfaces: SurfaceRange[] = [],
    points: number[] = [],
    normals: number[] = [];
  for (const material of Object.keys(names) as Slot[]) {
    const firstIndex = points.length / 3;
    for (const panel of visual) {
      if (panel.slot !== material) continue;
      for (const tri of retainingTriangles(panel, false)) {
        const n = normal(tri);
        for (const v of tri) {
          points.push(...v);
          normals.push(...n);
        }
      }
    }
    const indexCount = points.length / 3 - firstIndex;
    if (indexCount) surfaces.push({ slot: names[material], firstIndex, indexCount });
  }
  const contact = retainingPanels(profile, 2).flatMap((p) =>
    retainingTriangles(p, true).flatMap((t) => t.flat()),
  );
  const index = (array: readonly number[]) =>
    Uint16Array.from({ length: array.length / 3 }, (_, i) => i);
  return {
    id: profile.id,
    frame: profile.frame,
    level,
    geometry: [
      {
        id: parseLocalId("curved-retaining-bed", ""),
        positions: Float32Array.from(points),
        normals: Float32Array.from(normals),
        indices: index(points),
        mapping: { kind: "triplanar", metresPerUnit: 1 },
        surfaces,
      },
    ],
    collision: [{ positions: Float32Array.from(contact), indices: index(contact) }],
  };
}
