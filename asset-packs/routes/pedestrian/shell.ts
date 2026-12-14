import type { Point } from "../core/index";
import type { RouteSkin } from "../core/skin";
import { atY } from "./alignment";
import type { PedestrianSection, PedestrianPlan } from "./alignment";
import type { PedestrianValues } from "./controls";
import { pave } from "./paving";
import { drape, knot, surround } from "./surface";

type Flank = "left" | "right";
/** @param p - Earlier point. @param h - Plumb rise in metres.
 * @returns Elevated point with the same plan coordinates. */
const lift = (p: Point, h: number) => atY(p, p[1] + h);
/** @param s - Physical cross-section. @param side - Side relative to travel.
 * @returns Inside boundary of a curb, or first soil point without a rim. */
const lip = (s: PedestrianSection, side: Flank) =>
  knot(s.deck, side === "left" ? 0 : s.deck.length - 1);
/** @param s - One side of one course. @param side - Side relative to travel.
 * @param v - Resolved dimensions. @returns Left-to-right horizontal spans;
 * vertical reveals are handled separately because they cannot own a cap. */
function margins(s: PedestrianSection, side: Flank, v: PedestrianValues) {
  const west = side === "left",
    curb = west ? v.leftCurb : v.rightCurb,
    verge = west ? v.leftShoulder : v.rightShoulder;
  const edge = s[side],
    start = lip(s, side);
  const spans: { name: string; paint: string; l: Point; r: Point }[] = [];
  const push = (name: string, paint: string, inner: Point, outer: Point) => {
    spans.push({
      name: side + "." + name,
      paint,
      l: west ? outer : inner,
      r: west ? inner : outer,
    });
  };
  if (curb) push("curb", "curb", lift(start, v.curbHeight), lift(edge.foot, v.curbHeight));
  if (verge) push("verge", "shoulder", edge.foot, edge.toe);
  return spans;
}
/** @param skin - Batched structural writer. @param s - A physical socket.
 * @param v - Design. @param start - Flip the outward normal at the entry.
 * @returns A split end cap instead of a giant rectangle filling voids above a verge. */
function cap(skin: RouteSkin, s: PedestrianSection, v: PedestrianValues, start: boolean) {
  const strip = (id: string, a: Point, b: Point) => {
    const p = atY(a, s.underside),
      q = atY(b, s.underside);
    if (start) skin.quad(id, "bedding", a, b, q, p, true);
    else skin.quad(id, "bedding", a, p, q, b, true);
  };
  for (let i = 1; i < s.deck.length; i++) strip("foundation", knot(s.deck, i - 1), knot(s.deck, i));
  for (const side of ["left", "right"] as const)
    for (const p of margins(s, side, v)) strip(p.name, p.l, p.r);
}

/** @param skin - Shared writer. @param v - Trim and verge dimensions.
 * @param a - Leading station. @param b - Following station.
 * @param side - The exterior normal is negative right on the left verge.
 * @param index - Row address for separately selectable interrupted lights.
 * @returns After drawing shoulders, curb sides, inlay and exposed haunch. */
function flank(
  skin: RouteSkin,
  v: PedestrianValues,
  a: PedestrianSection,
  b: PedestrianSection,
  side: Flank,
  index: number,
) {
  const west = side === "left";
  const wall = (
    id: string,
    paint: string,
    p: Point,
    q: Point,
    r: Point,
    s: Point,
    outward: boolean,
  ) => {
    // p→q follows travel at the top, s→r at the bottom. +Z × −Y
    // is +X; reverse winding for left outer and right inner surfaces.
    if (west === outward) skin.quad(id, paint, p, s, r, q, true);
    else skin.quad(id, paint, p, q, r, s, true);
  };
  const edge = a[side],
    tail = b[side];
  wall(
    side + ".haunch",
    "bedding",
    edge.toe,
    tail.toe,
    atY(tail.toe, b.underside),
    atY(edge.toe, a.underside),
    true,
  );
  const from = margins(a, side, v),
    to = margins(b, side, v);
  for (const [i, p] of from.entries()) {
    const q = to[i];
    if (!q) throw new Error("Mismatched curb sections");
    if (p.paint === "curb" && v.guide) skin.contactQuad(p.l, q.l, q.r, p.r);
    else skin.quad(p.name, p.paint, p.l, q.l, q.r, p.r, true);
    if (p.paint !== "curb") continue;
    if (v.curbHeight) {
      const x = lip(a, side),
        y = lip(b, side);
      wall(p.name, p.paint, lift(x, v.curbHeight), lift(y, v.curbHeight), y, x, false);
      wall(
        p.name,
        p.paint,
        lift(edge.foot, v.curbHeight),
        lift(tail.foot, v.curbHeight),
        tail.foot,
        edge.foot,
        true,
      );
    }
    if (v.guide) {
      // Span one physical cap at a time so separate modules need no
      // shared lighting state. The insert replaces its exact footprint.
      const u = (1 - v.guide) / 2,
        t = (1 - v.duty) / 2,
        h = 0;
      const id = side + ".inlay" + (v.duty < 1 ? "." + String(index) : "");
      const panel = { front: [p.l, p.r], back: [q.l, q.r] };
      surround(skin, panel, p.name, p.paint, 0, 1, u, t);
      drape(skin, panel, id, "stripe", [
        [u, t, h],
        [u, 1 - t, h],
        [1 - u, 1 - t, h],
        [1 - u, t, h],
      ]);
    }
  }
}

/** @param skin - Physical and optical writer. @param v - Step design.
 * @param a - Last lower-index profile. @param b - First next profile.
 * @param level - Step number, independent of curve subdivision.
 * @returns A vertical riser. For a descent its winding reverses naturally.
 * A surveyed toe may be identical on the two sides: keep just the remaining
 * triangular section there, not an invalid zero-area physics triangle. */
function riser(
  skin: RouteSkin,
  v: PedestrianValues,
  a: PedestrianSection,
  b: PedestrianSection,
  level: number,
) {
  const id = "riser." + String(level);
  const left = lip(a, "left"),
    right = lip(a, "right"),
    nextLeft = lip(b, "left"),
    nextRight = lip(b, "right");
  // All treads are level; the whole cross-section is a single vertical
  // rectangle, even when it is approached through a curved, tapering flight.
  skin.contactQuad(left, nextLeft, nextRight, right);
  if (v.nose) {
    const h = v.nose / 1000,
      ascend = v.rise > 0;
    if (h > Math.abs(v.rise / v.steps) + 1e-9) throw new RangeError("Nosing exceeds riser height");
    const y = Math.max(left[1], nextLeft[1]) - h;
    const x = atY(left, y),
      z = atY(right, y),
      trim = "nosing." + String(level);
    skin.quad(ascend ? id : trim, ascend ? "bedding" : "stripe", left, x, z, right);
    skin.quad(ascend ? trim : id, ascend ? "stripe" : "bedding", x, nextLeft, nextRight, z);
  } else skin.quad(id, "bedding", left, nextLeft, nextRight, right);
  for (const side of ["left", "right"] as const) {
    const from = margins(a, side, v),
      to = margins(b, side, v);
    for (const [i, p] of from.entries()) {
      const q = to[i];
      if (!q) throw new Error("Missing riser fill");
      if (p.l[1] !== q.l[1]) skin.tri(p.name, p.paint, p.l, q.l, q.r, true);
      if (p.r[1] !== q.r[1]) skin.tri(p.name, p.paint, p.l, q.r, p.r, true);
    }
  }
}

/** @param skin - Empty bounded SDK writer. @param plan - Verified alignment.
 * @returns Emitted fine feature counts. Foundation and exposed surfaces are
 * independent from material detail; the contact resource cannot switch with LOD. */
export function sweepPedestrian(skin: RouteSkin, plan: PedestrianPlan) {
  const { values: v, rows } = plan;
  let units = 0,
    pebbles = 0;
  for (const row of rows) {
    const prev = rows[row.index - 1],
      { a, b } = row;
    if (!prev) cap(skin, a, v, true);
    else if (prev.level !== row.level) riser(skin, v, prev.b, a, row.level);
    const counts = pave(skin, row, v);
    units += counts.units;
    pebbles += counts.pebbles;
    for (const side of ["left", "right"] as const) flank(skin, v, a, b, side, row.index);
    const base = (s: PedestrianSection, side: Flank) => atY(s[side].toe, s.underside);
    skin.quad(
      "soffit",
      "bedding",
      base(a, "left"),
      base(a, "right"),
      base(b, "right"),
      base(b, "left"),
      true,
    );
    if (row.index === rows.length - 1) cap(skin, b, v, false);
  }
  return { units, pebbles };
}
