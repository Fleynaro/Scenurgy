import type { Socket } from "@scenurgy/levels-pack";
import type { Area, Pin, XZ } from "../contracts";
import { boundsOf, pointInPolygon, segmentDistance } from "../core";
import { profile } from "./finish";
import { cut, distance, EPS, fail, points, within, type Chamber } from "./geometry";

type Ring = readonly XZ[];
const turn = (a: XZ, b: XZ, c: XZ) => (b.x - a.x) * (c.z - a.z) - (b.z - a.z) * (c.x - a.x);
const threshold = 1e-8;

function bends(ring: Ring, i: number) {
  const p = ring.at(i - 1),
    q = ring[i],
    r = ring[(i + 1) % ring.length];
  if (!p || !q || !r) throw Error("Missing polygon vertex");
  return turn(p, q, r);
}

/** @param a - Reflex source. @param b - Candidate endpoint.
 * @param ring - A simple oriented ring. @returns True only for a strictly
 * internal diagonal. A midpoint test alone accepts a cut that leaves the
 * room, reenters around a notch and then leaves it again. */
function inside(a: XZ, b: XZ, ring: Ring) {
  for (const [i, c] of ring.entries()) {
    const d = ring[(i + 1) % ring.length];
    if (!d) return false;
    if (c !== a && c !== b && segmentDistance(c, a, b) < EPS) return false;
    if (c === a || c === b || d === a || d === b) continue;
    if (turn(a, b, c) * turn(a, b, d) < 0 && turn(c, d, a) * turn(c, d, b) < 0) return false;
  }
  return pointInPolygon({ x: (a.x + b.x) / 2, z: (a.z + b.z) / 2 }, ring);
}

function usable(ring: Ring) {
  const { min, max } = boundsOf(ring);
  const centre = ring.reduce(
    (c, p) => ({ x: c.x + p.x / ring.length, z: c.z + p.z / ring.length }),
    { x: 0, z: 0 },
  );
  return (
    max.x - min.x >= 3 &&
    max.z - min.z >= 3 &&
    within(
      ring.map((p) => [p.x, p.z]),
      centre,
      1.15,
    )
  );
}

/** @param area - Validated outer ring, not a bounding box.
 * @param pins - Protect exact entrances and furniture near diagonal cuts.
 * @returns Convex cells using original vertices. Every split removes a reflex
 * turn; reject collinear seams rather than inventing a T-shaped connection.
 * Finite backtracking handles a first choice that leaves a sliver or an
 * unusable room. It is deliberately not an unbounded polygon optimizer. */
export function partition(area: Area, pins: readonly Pin[]): Ring[] {
  const ring = area.points.filter((_, i) => Math.abs(bends(area.points, i)) > threshold);
  if (ring.length < 3 || ring.length > 32) fail(area.id, "Room needs 3–32 usable edges", "budget");
  const origin = ring[0];
  if (!origin) fail(area.id, "Empty room", "invalid");
  if (ring.reduce((sum, a, i) => sum + turn(origin, a, ring[(i + 1) % ring.length] ?? a), 0) < 0)
    ring.reverse();
  const pinsHere = pins.filter(
    (p) =>
      (p.role === "object" || p.role === "entry") &&
      (p.floor ?? 0) === (area.floor ?? 0) &&
      pointInPolygon(p.at, ring),
  );
  let attempts = 0;
  function divide(r: Ring): Ring[] | undefined {
    if (++attempts > 512) fail(area.id, "Partition search exhausted its diagonal budget", "budget");
    const reflex = r.findIndex((_, i) => bends(r, i) < -threshold);
    if (reflex < 0) return usable(r) ? [r] : undefined;
    const shifted = [...r.slice(reflex), ...r.slice(0, reflex)];
    const a = shifted[0];
    if (!a) return;
    const alternatives = shifted
      .flatMap((b, i) => {
        if (i < 2 || i === shifted.length - 1) return [];
        const span = distance(a, b);
        if (
          span < 2.4 ||
          !inside(a, b, r) ||
          pinsHere.some((p) => segmentDistance(p.at, a, b) < 1.1)
        )
          return [];
        const l = shifted.slice(0, i + 1),
          h = [b, ...shifted.slice(i + 1), a];
        if (
          [bends(l, 0), bends(l, l.length - 1), bends(h, 0), bends(h, h.length - 1)].some(
            (x) => x <= threshold,
          )
        )
          return [];
        return [{ l, h, span }];
      })
      .sort((a, b) => a.span - b.span);
    for (const option of alternatives) {
      const first = divide(option.l);
      if (!first) continue;
      const second = divide(option.h);
      if (second) return [...first, ...second];
    }
    return;
  }
  const parts = divide(ring);
  if (!parts)
    fail(
      area.id,
      "Room cannot be divided into walkable convex cells with clear paired openings",
      "unsupported",
    );
  return parts;
}

/** @param cells - Siblings from a single area, preserving their exact ring.
 * Every internal diagonal occurs twice with reversed endpoints. Two real
 * native openings sharing the same plane need no zero-length fake corridor.
 * External edges remain available for entrance pins and authored passages. */
export function joinPartitions(cells: readonly Chamber[]) {
  const prior = new Map<string, Chamber>();
  let pairs = 0;
  for (const cell of cells) {
    const ring = points(cell.cell.outline);
    for (const [i, a] of ring.entries()) {
      const b = ring[(i + 1) % ring.length];
      if (!b) continue;
      const left = prior.get(JSON.stringify([b, a]));
      if (!left) {
        prior.set(JSON.stringify([a, b]), cell);
        continue;
      }
      const yaw = Math.atan2(b.z - a.z, b.x - a.x) - Math.PI / 2;
      const port: Socket = {
        via: "seam" + left.id + "." + cell.id,
        at: [(a.x + b.x) * 0.5, cell.cell.at[1], (a.z + b.z) * 0.5],
        width: Math.min(7, distance(a, b) - 0.48),
        height: 3.05,
        profile: profile(cell.context, cell.kind === "cave"),
        yaw,
      };
      const right = cut(cell.cell, port),
        other = cut(left.cell, { ...port, yaw: yaw + Math.PI });
      if (!right || !other) fail(cell.source, "No room for both jambs on partition");
      cell.cell = right;
      left.cell = other;
      cell.adjacent.push(left.id);
      left.adjacent.push(cell.id);
      ++pairs;
    }
  }
  const first = cells[0];
  if (first && pairs !== cells.length - 1)
    fail(first.source, "Incomplete interior partition", "failed");
}
