import type { Deck } from "../layout";
import type { Bus, Paint, Pen, V } from "../mesh";
import type { Bank, Cut, Span } from "./plan";
import { driven, driverSide, wall } from "./plan";

/** @param b - Current assembly. @param id - Semantic owner.
 * @param type - Registered construction type. @param paint - Shared finish.
 * @param centre - Position in section-local metres. @param size - Full size.
 * @returns Nothing. Cut-outs have to exist in collision as well as optics,
 * so each slab segment, cheek and tread owns its own matching box proxy. */
function solid(b: Bus, id: string, type: string, paint: Paint, centre: V, size: V): void {
  b.box(id, type, paint, centre, size);
  b.proxy(id, centre, size);
}

/** @param b - Current assembly.
 * @param id - Deck address.
 * @param deck - Floor and slab datums.
 * @param cuts - Edge-connected cut-outs including simultaneous opposing cuts.
 * @param banks - Aisle locations.
 * @param stair - Lower-deck stair footprint, where the slab continues below the treads.
 * @returns Nothing. Sort all breakpoints along Z. Within an interval the
 * remaining cross-section is exactly [left lip, right lip]. Unlike an
 * overlaid dark patch, this leaves an actual hole above every stair tread. */
export function slab(
  b: Bus,
  id: string,
  deck: Deck,
  cuts: readonly Cut[],
  banks: readonly Bank[],
  stair: Cut | undefined,
): void {
  const { d, p } = b;
  const thick = deck.index ? 0.11 : 0.07,
    half = d.width / 2 - 0.06;
  // The slab continues beneath both the cockpit and the staircase.
  // Split only the upper face there so that a ray under a seat, stair
  // or console is never interpreted as a hit on the aisle material.
  const reserved: Cut[] = [];
  if (stair) reserved.push(stair);
  if (!deck.index && driven(b))
    reserved.push({
      side: driverSide(b),
      hi: d.front,
      lo: d.front - 1.25,
      lip: wall(b) - Math.min(0.92, wall(b) - 0.035),
    });
  const panels: { left: number; right: number; lo: number; hi: number }[] = [];
  const points = [
    ...new Set([d.back, d.front, ...[...cuts, ...reserved].flatMap((q) => [q.lo, q.hi])]),
  ].sort((a, c) => a - c);
  const paint: Paint =
    p.floorFinish === "wood" ? "timber" : p.floorFinish === "rubber" ? "rubber" : "floor";
  for (const [i, hi] of points.entries()) {
    const lo = points[i - 1];
    // Opposing doors can generate numerically equivalent end stations.
    // Sub-0.1 mm slivers are below the construction resolution.
    if (lo === undefined || hi - lo < 0.0001) continue;
    let left = -half,
      right = half;
    const z = (lo + hi) / 2;
    for (const cut of cuts)
      if (z > cut.lo && z < cut.hi) {
        if (cut.side < 0) left = Math.max(left, -cut.lip);
        else right = Math.min(right, cut.lip);
      }
    const name = id + ".floor" + String(i);
    const c: V = [(left + right) / 2, deck.floor - thick / 2, z],
      size: V = [right - left, thick, hi - lo];
    let innerLeft = Math.max(left, Math.min(...banks.map((bank) => bank.x)));
    let innerRight = Math.min(right, Math.max(...banks.map((bank) => bank.x)));
    for (const keep of reserved)
      if (z > keep.lo && z < keep.hi) {
        if (keep.side < 0) innerLeft = Math.max(innerLeft, -keep.lip);
        else innerRight = Math.min(innerRight, keep.lip);
      }
    // Absorb floating-point residuals in the aisle face at an exact join.
    if (innerLeft - left < 0.0001) innerLeft = left;
    if (right - innerRight < 0.0001) innerRight = right;
    panels.push({ left: innerLeft, right: innerRight, lo, hi });
    const top = deck.floor,
      underside = top - thick;
    b.add(name, "DeckFloor", c, [paint, "ceiling"], (m) => {
      if (innerLeft > left) walkingFace(m, paint, top, left, innerLeft, lo, hi);
      if (right > innerRight) walkingFace(m, paint, top, innerRight, right, lo, hi);
      m.face(
        "ceiling",
        [0, -1, 0],
        [left, underside, lo],
        [right, underside, lo],
        [right, underside, hi],
        [left, underside, hi],
      );
      for (const sign of [-1, 1]) {
        const u = sign < 0 ? left : right,
          t = sign < 0 ? lo : hi;
        m.face(
          paint,
          [sign, 0, 0],
          [u, top, lo],
          [u, top, hi],
          [u, underside, hi],
          [u, underside, lo],
        );
        m.face(
          paint,
          [0, 0, sign],
          [left, top, t],
          [right, top, t],
          [right, underside, t],
          [left, underside, t],
        );
      }
    });
    b.proxy(name, c, size);
    if (p.aisleEdges)
      for (const bank of banks) {
        if (bank.x < left + 0.02 || bank.x > right - 0.02) continue;
        b.box(
          name + (bank.side < 0 ? ".left" : ".right"),
          "AisleMarking",
          "rail",
          [bank.x, deck.floor + 0.0015, z],
          [0.026, 0.003, hi - lo],
          1,
        );
      }
  }
  // Every permitted aisle includes X=0 even when the banks differ.
  const at: V = [0, deck.floor, (d.front + d.back) / 2];
  b.add(id + ".aisle", "Aisle", at, [paint], (m) => {
    for (const panel of panels)
      walkingFace(m, paint, deck.floor, panel.left, panel.right, panel.lo, panel.hi);
  });
  b.port(id + ".aisle", "aisle", at);
}

/** @param m - Active geometry pass. @param paint - Walking finish.
 * @param y - Absolute surface height in section metres.
 * @param left - Minimum X. @param right - Maximum X.
 * @param lo - Rear Z. @param hi - Front Z.
 * @returns Nothing. Adjacent regions share the same exact top elevation. */
function walkingFace(
  m: Pen,
  paint: Paint,
  y: number,
  left: number,
  right: number,
  lo: number,
  hi: number,
): void {
  m.face(paint, [0, 1, 0], [left, y, lo], [right, y, lo], [right, y, hi], [left, y, hi]);
}

/** @param b - Assembly. @param id - Reserved floor mat.
 * @param deck - Floor elevation. @param bank - Signed side and usable width.
 * @param bay - Unoccupied interval.
 * @returns Nothing. Fit a non-slip pad inside the actual free run. A short
 * remnant below 350 mm is not a standing position and receives no marking. */
export function standing(b: Bus, id: string, deck: Deck, bank: Bank, bay: Span): void {
  const width = bank.width - 0.09,
    run = bay.hi - bay.lo - 0.06;
  if (width < 0.3 || run < 0.35) return;
  b.box(
    id,
    "StandingArea",
    "rubber",
    [bank.x + (bank.side * bank.width) / 2, deck.floor + 0.001, (bay.hi + bay.lo) / 2],
    [width, 0.002, run],
  );
}

/** @param b - Section. @param id - Parent deck.
 * @param deck - Lower floor. @param cut - Opening reserved for one wheel.
 * @returns Nothing. A five-sided hollow case would risk blocking the wheel
 * on the outside. Leave the outboard face to the pierced body panel. */
export function wheelBox(b: Bus, id: string, deck: Deck, cut: Cut): void {
  const { d } = b,
    { lo, hi, side, lip } = cut;
  const out = d.width / 2 - 0.06,
    width = out - lip,
    x = (side * (out + lip)) / 2,
    z = (hi + lo) / 2;
  const bottom = deck.floor - 0.07,
    top = d.radius + d.arch;
  // A crown and cheek each use a 20 mm sheet. With an 80 mm arch rebate
  // the front and rear walls cannot intersect the swept tyre cylinder.
  solid(b, id, "WheelBox", "floor", [x, top - 0.01, z], [width, 0.02, hi - lo]);
  const h = top - 0.02 - bottom,
    y = bottom + h / 2;
  solid(b, id + ".wall", "WheelBoxPanel", "trim", [side * (lip + 0.01), y, z], [0.02, h, hi - lo]);
  for (const end of [-1, 1])
    solid(
      b,
      id + (end < 0 ? ".rear" : ".front"),
      "WheelBoxPanel",
      "trim",
      [x + side * 0.01, y, z + end * ((hi - lo) / 2 - 0.01)],
      [width - 0.02, h, 0.02],
    );
}

/** @param b - Assembly. @param id - Stair root.
 * @param cut - Unoccupied rectangular well.
 * @param lower - Ascending start height. @param upper - Final landing height.
 * @returns Nothing. Ascend toward the rear. Landing access is lateral at
 * both ends so the run can terminate next to the closed end of a bus. */
export function stairs(b: Bus, id: string, cut: Cut, lower: number, upper: number): void {
  const { lo, hi, side, lip } = cut;
  const width = wall(b) - lip,
    x = side * (lip + width / 2);
  const n = Math.ceil((upper - lower) / 0.245),
    rise = (upper - lower) / n,
    depth = (hi - lo) / n;
  b.add(id, "Staircase", [x, lower, hi], [], () => {}, -1);
  // The stringers bear every tread, touching the floor at one end and the
  // underside of the landing at the other. Keep the volume beneath open.
  for (const s of [-1, 1]) {
    const u = x + s * (width / 2 - 0.036),
      base: V = [u, lower, hi],
      end: V = [u, upper - 0.062, lo];
    b.add(id + (s < 0 ? ".left" : ".right"), "StairStringer", base, ["steel"], (m) => {
      m.beam("steel", base, end, 0.052, 0.115);
    });
  }
  for (let i = 0; i < n; i++) {
    const y = lower + rise * (i + 1),
      z = hi - (i + 0.5) * depth,
      name = id + ".step" + String(i);
    solid(b, name, "StairTread", "floor", [x, y - 0.024, z], [width, 0.048, depth]);
    b.box(
      name + ".edge",
      "StairNosing",
      "rail",
      [x, y + 0.002, z + depth / 2 - 0.017],
      [width, 0.004, 0.034],
      1,
    );
  }
  // Guard the long drop, with the rear 440 mm left open for the landing.
  const railX = side * (lip - 0.026);
  const begin: V = [railX, upper + 0.89, lo + 0.44],
    end: V = [railX, upper + 0.89, hi - 0.035];
  b.add(id + ".guard", "GuardRail", begin, ["rail"], (m) => {
    for (const pt of [begin, end]) m.beam("rail", [railX, upper, pt[2]], pt, 0.031, 0.031);
    m.beam("rail", begin, end, 0.036, 0.036);
  });
  // The sloping handrail runs outboard to leave both inboard landings open.
  const u = side * (wall(b) - 0.043),
    a: V = [u, lower + 0.94, hi - depth / 2],
    c: V = [u, upper + 0.86, lo + depth / 2];
  b.add(
    id + ".rail",
    "GrabRail",
    a,
    ["rail"],
    (m) => {
      m.beam("rail", a, c, 0.032, 0.032);
      m.beam("rail", a, [u, lower + rise, a[2]], 0.026, 0.026);
      m.beam("rail", c, [u, upper, c[2]], 0.026, 0.026);
    },
    1,
  );
}
