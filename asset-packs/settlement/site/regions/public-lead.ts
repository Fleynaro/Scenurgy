import type { Cell } from "../model";
import type { FrontierPort } from "../frontier";

/** Signed limits of a finite straight-ahead public approach. These are
 * station coordinates in the original road frame, not new graph exits. */
export type PublicLead = readonly [Cell, Cell];

/** @param lead - Untrusted shape at an author, worker or restore boundary.
 * @returns A single axial strip with room for a fixed join, a tangent and two transition stations
 * at each end and at least three wholly straight stations in between. */
export function validPublicLead(lead: unknown): lead is PublicLead {
  const coordinate = (x: unknown) =>
    typeof x === "number" && Number.isSafeInteger(x) && Math.abs(x) <= 2 ** 24;
  const station = (v: unknown): v is Cell =>
    Array.isArray(v) && v.length === 2 && coordinate(v[0]) && coordinate(v[1]);
  if (!Array.isArray(lead) || lead.length !== 2) return false;
  const a: unknown = lead[0],
    b: unknown = lead[1];
  if (!station(a) || !station(b)) return false;
  const x = Math.abs(a[0] - b[0]),
    z = Math.abs(a[1] - b[1]);
  return (!x || !z) && x + z >= 10 && x + z <= 128;
}

/** @param a - First strip. @param b - Second strip.
 * @returns Endpoint order carries no sense of travel: the measured public
 * port is always authoritative for the outward direction. */
export function sameLead(a: PublicLead | undefined, b: PublicLead | undefined) {
  if (!a || !b) return a === b;
  return a.every(([x, z]) => b.some((c) => c[0] === x && c[1] === z));
}

/** @param p - Independently derived boundary outlet. @param lead - Signed limits.
 * @returns Inclusive outgoing depths, or no matching existing road.
 * Neither the first two axial stations nor the old survey can be changed. */
export function publicDepths(p: FrontierPort, lead: PublicLead): Cell | undefined {
  if (p.kind !== "road") return;
  const axis = p.out[0] === 0 ? 1 : 0,
    cross = axis === 0 ? 1 : 0;
  if (!lead.every((q) => q[cross] === p.at[cross])) return;
  const depth = (q: Cell) => (q[axis] - p.at[axis]) * p.out[axis];
  const a = depth(lead[0]),
    b = depth(lead[1]);
  if (Math.min(a, b) < 3) return;
  return [Math.min(a, b), Math.max(a, b)];
}

/** @param offset - Original integer, single-step guide by station depth.
 * @param depth - Index of this sample, not the row that consumes it.
 * @param span - Signed cut-in/cut-out in the outlet frame.
 * @returns A monotone taper anchored at each actual join. Simply clamping
 * each old sample independently can make a new zigzag: 0,-1,0 encloses
 * a two-by-two loop right at the transition. Start with a tangent repeat
 * instead; an integer offset of at most two then takes at most two steps.
 *
 * A row consumes samples d-1 and d. Keeping both original samples on
 * the first and last rows preserves the neighbouring approach meshes,
 * even when there was a parallel join across the boundary. */
export function constrainLead(offset: (d: number) => number, depth: number, span: Cell) {
  const [first, last] = span;
  if (depth <= first || depth >= last - 1) return offset(depth);
  const inward = (v: number, n: number) => (v > 0 ? Math.max(0, v - n) : Math.min(0, v + n));
  if (depth <= first + 2) return inward(offset(first), depth - first - 1);
  if (depth >= last - 3) return inward(offset(last - 1), last - depth - 2);
  return 0;
}
