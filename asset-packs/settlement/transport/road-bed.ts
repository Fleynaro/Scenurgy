import type { DurableId, Vec3 } from "@scenurgy/contracts";
import { covers } from "@scenurgy/generation/routes/coverage";
import { readFaces, respectsPatchHeight } from "@scenurgy/generation/routes/mesh";
import type { Face, HorizontalPatch } from "@scenurgy/generation/routes/mesh";
import type { BearingContributor, RoadBearingSurvey } from "./bearing";
import type { PlanarRoadDeckRequest } from "./planar-deck";

export interface RoadBedDemand extends PlanarRoadDeckRequest {
  readonly road: DurableId;
  readonly bed: DurableId;
}
type Role = "road" | "bed";
type Layer = "geometry" | "collision";
export type RoadBedEvidence =
  | { readonly kind: "Verified"; readonly road: DurableId; readonly bed: DurableId }
  | { readonly kind: "Rejected"; readonly reason: "Scope" | "Profile" }
  | {
      readonly kind: "Rejected";
      readonly reason: "BudgetExceeded" | "InvalidMesh" | "Penetration" | "Gap";
      readonly role: Role;
      readonly layer: Layer;
    };

const origin = [0, 0, 0] as const;
const within = (value: number) =>
  Number.isSafeInteger(value) && Math.abs(value) <= 64000 && value % 125 === 0;

function footprint(demand: RoadBedDemand) {
  const { fromMm: a, toMm: b, widthMm, thicknessMm } = demand;
  if (
    !a.every(within) ||
    !b.every(within) ||
    !within(widthMm / 2) ||
    widthMm <= 0 ||
    widthMm > 16000 ||
    !within(thicknessMm) ||
    thicknessMm <= 0 ||
    thicknessMm > 4000 ||
    !within(a[1] - thicknessMm) ||
    !within(b[1] - thicknessMm) ||
    (a[0] === b[0]) === (a[2] === b[2])
  )
    return;
  const along = a[0] !== b[0] ? 0 : 2;
  const axisWidth = (axis: 0 | 2, side: -1 | 1) => (along === axis ? 0 : (side * widthMm) / 2);
  const bound = (axis: 0 | 2, side: -1 | 1) =>
    (side === -1 ? Math.min(a[axis], b[axis]) : Math.max(a[axis], b[axis])) + axisWidth(axis, side);
  const x0 = bound(0, -1),
    x1 = bound(0, 1),
    z0 = bound(2, -1),
    z1 = bound(2, 1);
  const run = b[along] - a[along];
  if (Math.abs(run) < 125 || Math.abs(run) > 100000 || ![x0, x1, z0, z1].every(within)) return;
  const rect: HorizontalPatch = { x0: 2 * x0, x1: 2 * x1, z0: 2 * z0, z1: 2 * z1 };
  const expected = (u: number) =>
    2 * (a[1] - thicknessMm) * Math.abs(run) + (u - 2 * a[along]) * (b[1] - a[1]) * Math.sign(run);
  const offset = ([x, y, z]: Vec3) => y * Math.abs(run) - expected(along === 0 ? x : z);
  return { rect, offset };
}

/**
 * Check the *entire* direct bedding for a real proposed road in both streams.
 * The deck's downward underside and the substrate's upward surface must meet
 * on the same exact inclined or level plane, without overlap. Centreline samples
 * cannot prove support at the shoulders. A refusal asks the planner for a different
 * road or a separately verified load path; it never synthesizes missing land.
 * This is contact geometry, not a traffic or load-rating check, or authority.
 */
export function verifyRoadBed(
  demand: RoadBedDemand,
  road: BearingContributor,
  bed: RoadBearingSurvey["foundation"],
  signal?: AbortSignal,
): RoadBedEvidence {
  signal?.throwIfAborted();
  if (
    road.id !== demand.road ||
    bed.id !== demand.bed ||
    road.id === bed.id ||
    road.frame !== demand.frame ||
    bed.frame !== demand.frame ||
    !["soil", "foundation"].includes(bed.kind)
  )
    return { kind: "Rejected", reason: "Scope" };
  const shape = footprint(demand);
  if (!shape) return { kind: "Rejected", reason: "Profile" };
  const { rect, offset } = shape;
  for (const layer of ["geometry", "collision"] as const) {
    for (const [role, owner, side] of [
      ["road", road, -1],
      ["bed", bed, 1],
    ] as const) {
      signal?.throwIfAborted();
      const faces = readFaces(owner[layer], origin);
      if (typeof faces === "string") return { kind: "Rejected", reason: faces, role, layer };
      const plane: Face[] = [];
      const warp = (p: Vec3): Vec3 => [p[0], side * offset(p), p[2]];
      for (const f of faces) {
        if (f.max[0] < rect.x0 || f.min[0] > rect.x1 || f.max[2] < rect.z0 || f.min[2] > rect.z1)
          continue;
        // Signed half-mm/distance product stays safely integral under footprint and mesh
        // limits. The XZ projection, including its winding, remains unmodified.
        const [a, b, c] = f.points;
        const points = [warp(a), warp(b), warp(c)] as const;
        const high = Math.max(points[0][1], points[1][1], points[2][1]),
          low = Math.min(points[0][1], points[1][1], points[2][1]);
        const warped = {
          points,
          normal: f.normal,
          min: [f.min[0], low, f.min[2]],
          max: [f.max[0], high, f.max[2]],
        } satisfies Face;
        if (!respectsPatchHeight(warped, rect, 0, "atMost"))
          return { kind: "Rejected", reason: "Penetration", role, layer };
        plane.push(warped);
      }
      const proof = covers(plane, {
        normal: 1,
        sign: side,
        plane: 0,
        u: 0,
        v: 2,
        u0: rect.x0,
        u1: rect.x1,
        v0: rect.z0,
        v1: rect.z1,
      });
      if (proof !== "Covered")
        return {
          kind: "Rejected",
          reason: proof === "Budget" ? "BudgetExceeded" : "Gap",
          role,
          layer,
        };
    }
  }
  return { kind: "Verified", road: road.id, bed: bed.id };
}
