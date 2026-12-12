import type { Deck, Unit } from "../layout";
import type { Bus } from "../mesh";
import { stepDepth } from "../sides/steps";

/** Coordinate sign of one bank. */ export type Side = -1 | 1;
/** The same order makes tied stair candidates deterministic. */
export const sides = [-1, 1] as const;
/** An interval in signed section Z, measured in metres. */
export interface Span {
  /** Smaller Z, towards the rear. */ readonly lo: number;
  /** Larger Z, towards the nose. */ readonly hi: number;
}
/** A rectangular bite from the outside edge of a deck slab. */
export interface Cut extends Span {
  /** Side of the body. */ readonly side: Side;
  /** Distance from X=0 to the inboard lip, positive metres. */ readonly lip: number;
}
/** Binding between bank furniture and the moving aisle centre. */
export interface Bank {
  /** Local side sign. */ readonly side: Side;
  /** Number of transverse chairs in a row, reduced on narrow shells. */ readonly count: number;
  /** Signed X coordinate of the edge of the aisle. */ readonly x: number;
  /** Width between aisle and inner lining. */ readonly width: number;
}
/** @param b - Section geometry.
 * @returns True for the single occupied driving position. */
export const driven = (b: Bus) => !b.d.index && b.p.driverCab;
/** @param b - Section geometry.
 * @returns Inward face of the curtain with a 14 mm free margin. */
export const wall = (b: Bus) => b.d.width / 2 - 0.12;
/** @param b - Section geometry.
 * @returns Driver bank in the section's +X-right convention. */
export const driverSide = (b: Bus): Side => (b.p.driveSide === "left" ? -1 : 1);

/** @param b - Current section.
 * @returns Matched bank widths. Share surplus across the requested number
 * of columns to support e.g. 2+3 with one off-centre aisle. Preserve one
 * column either side where possible, then drop from the denser side first.
 * Rail and inter-seat clearances are included in this capacity calculation. */
export function banks(b: Bus): readonly Bank[] {
  const { p } = b;
  const width = 2 * wall(b) - p.aisleWidth;
  // Keep 52 mm along both edges for a stop button. A 340 mm seat cell
  // allows a compact bench position. These are artistic packaging limits.
  const usable = width - 0.104;
  // Keep 45 mm of the passage on either side of X=0. This preserves a
  // common datum between sections even with a three-seat bank opposite
  // an empty one. A single bank cannot borrow more than this travel.
  const travel = p.aisleWidth / 2 - 0.045;
  const limit = Math.floor((usable / 2 + travel) / 0.34);
  const seated = p.seating !== "standing" && p.seating !== "camper";
  let left = seated ? Math.min(limit, p.seatsLeft) : 1,
    right = seated ? Math.min(limit, p.seatsRight) : 1;
  while ((left + right) * 0.34 > usable && left + right > 0) {
    if (right >= left) right--;
    else left--;
  }
  // A bank without chairs need not push the other seats into the centre.
  // Shift only enough to give the fuller side its target cell width.
  const cell = Math.min(p.seatWidth + 0.012, usable / Math.max(1, left + right));
  const bias = Math.min(travel, Math.max(-travel, ((left - right) * cell) / 2));
  return sides.map((side) => ({
    side,
    count: side < 0 ? left : right,
    x: bias + (side * p.aisleWidth) / 2,
    width: width / 2 - side * bias,
  }));
}

/** @param d - Section envelope.
 * @param blocked - Occupied intervals in any order. Overlaps are legal.
 * @returns Complement, front first, trimming a 40 mm end rebate. */
export function free(d: Unit, blocked: readonly Span[]): Span[] {
  const spans: Span[] = [];
  let cursor = d.front - 0.04;
  const stop = d.back + 0.04;
  for (const item of [...blocked].sort((a, c) => c.hi - a.hi)) {
    const lo = Math.max(stop, item.hi);
    if (cursor > lo) spans.push({ lo, hi: cursor });
    cursor = Math.min(cursor, item.lo);
  }
  if (cursor > stop) spans.push({ lo: stop, hi: cursor });
  return spans;
}

/** @param b - Current unit.
 * @param deck - One resolved storey.
 * @returns Ground deck cuts labelled by physical cause. An axle forward of
 * the cabin lies in the bonnet. A floor entirely above the tyre envelope
 * spans the wheel without needing a cover or displacing a seat. */
export function apertures(b: Bus, deck: Deck) {
  const { p, d } = b,
    wheels: Cut[] = [],
    doors: Cut[] = [];
  if (!deck.index) {
    // Allow a 70 mm structural slab plus 10 mm running clearance. This
    // also ensures the top of a wheel case is never below the deck.
    if (deck.floor - 0.07 < 2 * d.radius + 0.01)
      for (const [index, z] of d.axles.entries()) {
        if (z > d.front) continue;
        const dual = p.dual && (d.index !== 0 || index > 0);
        // The case wall is 25 mm inboard of the last tread and 20 mm
        // thick, leaving at least 5 mm between its inner face and rubber.
        const lip = d.width / 2 - (dual ? 2 * d.tyreWidth + 0.05 : d.tyreWidth + 0.025) - 0.025;
        for (const side of sides) wheels.push({ side, lip, lo: z - d.arch, hi: z + d.arch });
      }
    const recess = stepDepth(d.width, deck.floor, d.clearance);
    if (recess > 0)
      for (const door of d.doors)
        doors.push({
          side: door.side,
          lip: d.width / 2 - recess,
          lo: door.z - door.width / 2,
          hi: door.z + door.width / 2,
        });
  }
  return { wheels, doors };
}

/** @param b - Section assembly.
 * @param side - One bank only. Opposite openings do not consume seats.
 * @param deck - Target deck.
 * @param wheels - Raised wheel casings.
 * @returns Occupancy constraints before installing a staircase or furniture. */
export function obstructions(b: Bus, side: Side, deck: Deck, wheels: readonly Cut[]): Span[] {
  if (deck.index) return [];
  const { d } = b;
  const result: Span[] = wheels.filter((item) => item.side === side);
  if (driven(b) && side === driverSide(b)) result.push({ lo: d.front - 1.25, hi: d.front });
  for (const door of d.doors)
    if (door.side === side)
      result.push({ lo: door.z - door.width / 2, hi: door.z + door.width / 2 });
  return result;
}

/** @param b - Rigid body.
 * @param floor - Lower storey.
 * @param wheels - Wheel openings under this section.
 * @returns One stair opening on the terminal section when there are two
 * decks. An unobstructed strip is reserved there by the section layout.
 * Search the whole allowed floor for a closer match to the desired station.
 * No random search or fixture-specific coordinates are needed. */
export function stairwell(b: Bus, floor: Deck, wheels: readonly Cut[]): Cut | undefined {
  const { d, p } = b;
  if (!d.last || !d.decks[1]) return;
  const target = d.front + (d.back - d.front) * { front: 0, middle: 0.5, rear: 1 }[p.stairPosition];
  let best: Cut | undefined,
    rank = Infinity;
  for (const side of sides)
    for (const { lo, hi } of free(d, obstructions(b, side, floor, wheels))) {
      // A 1.56 m minimum fits in the 1.65 m reserved run including end
      // rebates. Aim for a gentler pitch where more space is available.
      const length = Math.min(2.2, hi - lo - 0.04);
      if (length < 1.56) continue;
      const mid = Math.max(lo + 0.02 + length / 2, Math.min(hi - 0.02 - length / 2, target));
      const cost = Math.abs(mid - target) + 0.6 * (2.2 - length);
      if (cost < rank) {
        const lip = Math.max(0.19, wall(b) - 0.72);
        best = { side, lo: mid - length / 2, hi: mid + length / 2, lip };
        rank = cost;
      }
    }
  if (!best) throw Error("Reserved upper-deck stair bay is obstructed");
  return best;
}
