import type { Bounds, ResolveRequest } from "../../contracts";
import { dice } from "../../core/geometry";
import { footprint, measure, type Part, type Stock } from "./landscape";

const tolerance = 1e-4;
const clearance = 0.055;
const approachInset = 0.07;
type Rect = Readonly<{ x0: number; x1: number; z0: number; z1: number }>;

/** @param b - Native horizontal envelope in court-local metres.
 * @param r - Corridor as fed to the physical paving provider.
 * @returns True if the corridor clears the obstacle and side allowance. */
function clear(b: Bounds, r: Rect): boolean {
  return r.x1 + clearance <= b.min.x || r.x0 - clearance >= b.max.x ||
    r.z1 + clearance <= b.min.z || r.z0 - clearance >= b.max.z;
}

/** @param request - Signed garden with its pinned seed and quality request.
 * @param main - Primary axial wheel approach.
 * @param branch - Admitted, transverse carousel approach.
 * @param existing - Every signed part installed so far; it must not move.
 * @param stock - The native asset resolver for this park.
 * @returns Two new bearing courses closing a walk around existing planting,
 * or no legal loop. The external reserve, grade and land-use gates stay
 * with the parent court; a second entrance through the road is not inferred. */
export async function gardenLoop(
  request: ResolveRequest, main: Part, branch: Part, existing: readonly Part[], stock: Stock,
): Promise<readonly Part[] | undefined> {
  const walk = footprint(main), spur = footprint(branch);
  const hand = branch.at.x >= main.at.x ? 1 : -1;
  const seam = hand > 0 ? walk.max.x : walk.min.x;
  const outer = hand > 0 ? spur.max.x : spur.min.x;
  const from = spur.max.z;
  if (Math.abs((hand > 0 ? spur.min.x : spur.max.x) - seam) > tolerance ||
      Math.abs(main.at.y + main.asset.max.y - branch.at.y - branch.asset.max.y) > tolerance) return;
  const signedWidth = hand * (outer - seam);
  const blockers: Bounds[] = [];
  for (const p of existing) {
    if (p === main || p === branch) continue;
    let a = p.asset;
    // The branch lies outside the central platform; all fixed seats and
    // lamp feet still need an all-LOD clearance so an admission never
    // changes when the camera or a neighbouring page requests a new LOD.
    if (p.key.startsWith("seat") || p.key.startsWith("light")) {
      const { lod: _representation, ...controls } = a.params;
      const all = await measure(stock, request.lod, p.key, a.classId, a.providerId, controls);
      if (!all) return;
      a = all;
    }
    blockers.push(footprint({ ...p, asset: a }));
  }
  const preferOuter = dice(request.seed, "court:garden-loop:grove-side") < 0.55;
  /**
   * @returns Two perpendicular rectangles that share their full joined
   * end. The full width of the branch mouth meets the side edge of the
   * carousel spur; the return stops at the near edge of the primary walk.
   * Candidates are bounded by surveyed edges, not by city/seed fixtures.
   */
  function layout(): readonly [Rect, Rect] | undefined {
    // Prefer a broad tour round the existing grove. If the street
    // furniture/canopy closes that return, try a separate shorter loop
    // behind the waiting bench instead of shifting a tree or blocking the
    // old boarding route. Both choices rejoin the SAME signed main walk.
    for (const compact of [false,true]) {
      for (const width of [2.05, 1.85, 1.7, 1.6]) {
        const room = signedWidth - width - approachInset - clearance;
        if (room < 0) continue;
        const outside = Array.from({ length: 1 + Math.floor(room / 0.17) }, (_, i) => i * 0.17);
        if (!preferOuter) outside.reverse();
        const last = walk.max.z - (compact ? 6.05 : 0.075);
        const first = Math.max(from + (compact ? 3.75 : 6) + width, compact ? from : walk.max.z - 6);
        if (first > last) continue;
        for (let z1 = last; z1 >= first; z1 -= 0.045) {
          const join = z1 - width;
          for (const d of outside) {
            const far = outer - hand * (approachInset + d);
            const near = far - hand * width;
            const stem = { x0: Math.min(far,near), x1: Math.max(far,near), z0: from, z1: join };
            const end = { x0: Math.min(far,seam), x1: Math.max(far,seam), z0: join, z1 };
            if (blockers.every(b=>clear(b,stem) && clear(b,end))) return [stem,end];
          }
        }
      }
    }
    return undefined;
  }
  const route = layout();
  if (!route) return;
  /** @param key - Stable role in the footpath graph.
   * @param r - World-plan edges as certified by the clearance pass.
   * @returns A real course resting on the park datum with the surveyed
   * horizontal footprint. Reject a substituted stock that changes either. */
  const place = async (key: string, r: Rect) => {
    const reqWidth = r.x1 - r.x0, reqDepth = r.z1 - r.z0, rise = main.asset.max.y;
    const a = await stock(key, "public-paving", "base.public-paving", { width: reqWidth, depth: reqDepth, rise });
    if (!a.asset || Math.abs(a.asset.max.y - rise) > tolerance ||
        Math.abs(a.asset.min.x + reqWidth / 2) > tolerance || Math.abs(a.asset.max.x - reqWidth / 2) > tolerance ||
        Math.abs(a.asset.min.z + reqDepth / 2) > tolerance || Math.abs(a.asset.max.z - reqDepth / 2) > tolerance) return;
    return { key, asset: a.asset, at: { x: (r.x0 + r.x1) / 2, z: (r.z0 + r.z1) / 2, y: main.at.y }, yaw: 0 };
  };
  const bend = await place("loop-outside", route[0]), back = await place("loop-return", route[1]);
  if (!bend || !back) return;
  return [bend,back];
}
