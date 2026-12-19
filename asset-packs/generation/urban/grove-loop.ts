import type { Context, PageInput, Values } from "../contracts";
import { dice } from "../core";
import type { Parcel } from "./frontage";
import { offset, relative } from "./metric";
import type { Slot } from "./pockets";

// Both sweeps share the original front openings and fully paved rear return.
// The entrance forecourt and road are not part of this longitudinal frame.
export function walkFrame(width: number, depth: number) {
  const bed = Math.max(1.55, width * 0.14);
  return { bed, outer: bed + 2.45, start: -depth / 2 + 5.05, run: depth - 5.05 };
}

export type Loop = { leftBow: number; rightBow: number; leftSeat: number; rightSeat: number };
export const loopKeys = ["leftBow", "rightBow", "leftSeat", "rightSeat"] as const;
const enabled = (c: Context | undefined) => c?.region === "russia" &&
  (c.era === undefined || c.era === "modern") && c.density !== 0 &&
  c.plantCover !== 0 && c.parkPaths !== 0 && (c.urbanDetail ?? 1) >= 0.52;

// Keep at least 5.6 m for shade, or room for the signed table, border
// and a 75 cm passing bay. The derivative of 16t²(1-t)² never exceeds
// 3.08, so 0.135 of the run leaves >2.25 m normal to the travel line.
function limit(width: number, depth: number, seat: number) {
  const { outer, run } = walkFrame(width, depth);
  return Math.min(3.25, run * 0.135, width / 2 - outer - (seat ? 7.7 : 5.6));
}

/** Replay only certified curves. A partial recipe cannot move just the
 * paving under an old garden. A zero station means no table on that side. */
export function readLoop(p: Values, width: number, depth: number, context?: Context): Loop | undefined {
  const { leftBow, rightBow, leftSeat, rightSeat } = p;
  if (p.layout !== "walk" || !enabled(context) || width < 32.5 || depth < 27 ||
      typeof leftBow !== "number" || typeof rightBow !== "number" ||
      typeof leftSeat !== "number" || typeof rightSeat !== "number" ||
      !Number.isFinite(leftBow + rightBow + leftSeat + rightSeat) ||
      [leftSeat, rightSeat].some(t => t !== 0 && (t < 0.45 || t > 0.7)) ||
      leftBow < 0.75 || leftBow > limit(width, depth, leftSeat) ||
      rightBow < 0.75 || rightBow > limit(width, depth, rightSeat)) return;
  return { leftBow, rightBow, leftSeat, rightSeat };
}

/** The two outside edges grow toward existing table stops only. One
 * station grid is shared by the two paths, all three beds and all LODs. */
export function loopRings(p: Loop, width: number, depth: number) {
  const { start, run, bed, outer } = walkFrame(width, depth);
  return Array.from({ length: 13 }, (_, j) => {
    const t = j / 12;
    const pulse = (4 * t * (1 - t)) ** 2;
    const bay = (seat: number) => seat
      ? 0.75 * Math.max(0, 1 - ((t - seat) * run / 4.2) ** 2) ** 2 : 0;
    const left = pulse * p.leftBow, right = pulse * p.rightBow;
    return {
      z: start + t * run,
      edges: [-width / 2, -outer - left - bay(p.leftSeat), -bed - left,
        bed + right, outer + right + bay(p.rightSeat), width / 2] as const,
    };
  });
}

/** A physical address on a public sidewalk, never a through route, ramp,
 * pocket garden or authored field. Use the already selected seating, not
 * a second random furniture draw. Compute before checking page ownership. */
export function groveLoop(lot: Parcel, input: PageInput, stock: Slot[]) {
  const { at, yaw, pavingWidth: width, depth } = lot;
  if (width < 32.5 || depth < 27 || lot.kerbReach <= 0 || lot.court || lot.returns.length ||
      lot.courtLink || lot.ribbon || !enabled(lot.context) ||
      !enabled(input.contextAt(offset(at, yaw, 0, (lot.verge + lot.kerbReach) / 2)))) return;
  const { start, run, outer } = walkFrame(width, depth);
  let leftSeat = 0, rightSeat = 0;
  for (const slot of stock) {
    if (slot.options[0]?.classId !== "park-table") continue;
    const q = relative(at, yaw, slot.at);
    const t = (q.z - start) / run;
    if (q.x < 0) leftSeat = t;
    else rightSeat = t;
  }
  const bow = (side: string, seat: number) =>
    Math.floor(20 * limit(width, depth, seat) *
      (0.69 + 0.31 * dice(input.map.seed, lot.id + ":grove:" + side))) / 20;
  const paving = { leftBow: bow("left", leftSeat), rightBow: bow("right", rightSeat),
    leftSeat, rightSeat };
  if (!readLoop({ ...paving, layout: "walk" }, width, depth, lot.context)) return;
  const rings = loopRings(paving, width, depth);
  const fitted: Slot[] = [];
  for (const slot of stock) {
    const q = relative(at, yaw, slot.at);
    // Benches, service stock, the median and the outside shrub stay fixed.
    const kind = slot.options[0]?.classId;
    if (q.z < start || Math.abs(q.x) <= outer || (kind !== "tree" && kind !== "park-table")) {
      fitted.push(slot);
      continue;
    }
    // Include BOTH ends of every section touching the slot, even if the
    // root itself sits over a narrower course. Linear sides cannot extend
    // past these samples. Keep each tree's original outside boundary.
    const hand = Math.sign(q.x);
    const low = q.z - slot.depth / 2, high = q.z + slot.depth / 2;
    let shift = 0;
    for (const ring of rings) {
      if (ring.z < low - run / 12 || ring.z > high + run / 12) continue;
      shift = Math.max(shift, Math.abs(ring.edges[hand < 0 ? 1 : 4]) - outer);
    }
    const table = kind === "park-table";
    const position = offset(at, yaw, q.x + hand * shift * (table ? 1 : 0.5), q.z);
    if (!enabled(input.contextAt(slot.at)) || !enabled(input.contextAt(position))) return;
    const span = slot.width - (table ? 0 : shift);
    if (!table && span < 4.3) return;
    fitted.push({ ...slot, at: position, width: span });
  }
  return { stock: fitted, paving };
}
