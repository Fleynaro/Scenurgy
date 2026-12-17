import type { XZ } from "../contracts";
import type { Run } from "./district";
import { heading } from "./metric";
/** Coalesce numerical copies of a computed intersection. A micrometre is
 * three orders of magnitude finer than the Director's admitted precision. */
export const station = (p: XZ) =>
  String(Math.round(p.x * 1e6)) + ":" + String(Math.round(p.z * 1e6));
export const turn = (a: number, b: number) =>
  Math.abs(Math.atan2(Math.sin(a - b), Math.cos(a - b)));

/** @param outer - Largest radial half-section width (m). @param angle -
 * Smallest included angle, capped at 90 degrees. @returns Original physical
 * approach setback (m), including the common near-corner clearance. */
export const mouthSetback = (outer: number, angle: number) => outer / Math.tan(angle / 2) + 4.1;

interface Arm {
  run: Run;
  toward: XZ;
  angle: number;
}
export interface Junction {
  p: XZ;
  arms: Arm[];
  radius: number;
}

/** @param runs - Street graph. @returns Required radial cuts. Compute the
 * setback from the actual included angle and wider of the incident spans;
 * a right-angle assumption leaves a wedge unpaved at diagonal mouths. */
export function trim(runs: readonly Run[]) {
  const nodes = new Map<string, Junction>();
  for (const run of runs) {
    for (const [p, toward] of [
      [run.a, run.b],
      [run.b, run.a],
    ] as const) {
      const id = station(p);
      const n: Junction = nodes.get(id) ?? { p, arms: [], radius: 0 };
      // A far tap can be culled by one observer. Derive the bearing from
      // the original chord, never its differently rounded local fragment.
      const angle = run.baseline
        ? p === run.a
          ? heading(run.baseline.a, run.baseline.b)
          : heading(run.baseline.b, run.baseline.a)
        : heading(p, toward);
      n.arms.push({ run, toward, angle });
      nodes.set(id, n);
    }
  }
  for (const n of nodes.values()) {
    if (n.arms.length < 2) continue;
    let gap = Math.PI / 2;
    for (const a of n.arms)
      for (const b of n.arms) if (a !== b) gap = Math.min(gap, turn(a.angle, b.angle));
    if (
      n.arms.length === 2 &&
      turn(n.arms[0]?.angle ?? 0, n.arms[1]?.angle ?? 0) > Math.PI - 1e-7 &&
      n.arms[0]?.run.width === n.arms[1]?.run.width
    )
      continue;
    n.radius = mouthSetback(Math.max(...n.arms.map((a) => a.run.radius)), gap);
  }
  return nodes;
}

// Native Roads needs two metres of real contact between projected ends.
// Staggered authored mouths leave a larger inset on their own arm for the
// structural hub and a 1.50 m zebra + 1.00 m support tail. Spend only its
// surplus; this is not a tolerance for overlap or a synthetic road link.
const sharedSpan = 2.025;
const spareMouth = 0.28;
const alignment = 2 * Math.PI / 180;

/**
 * @param nodes - Original signed hub ownership after trim.
 * @param runs - Segmented source edges, with both actual mouths.
 * @param eligible - World-level veto for terrain, rail, and local usage.
 * @returns Nothing; compacts the existing radii in place, only when the
 * authored connector can honor both native mouths. Coordinates, widths
 * and every other route remain authoritative. Changes to a group of three
 * or more competing mouths are deliberately not inferred.
 */
export function shareStaggeredThroat(
  nodes: Map<string, Junction>,
  runs: readonly Run[],
  eligible: (edge: Run, first: Junction, second: Junction) => boolean,
): void {
  // Spans far longer (or shorter) than the window are never touched.
  const changes: { first: Junction; second: Junction; shorten: number }[] = [];
  const claims = new Map<Junction, number>();
  for (const edge of runs) {
    if (!edge.hard || edge.overRiver || edge.use || edge.transitOnly || !edge.baseline) continue;
    const first = nodes.get(station(edge.a)), second = nodes.get(station(edge.b));
    if (!first || !second || first === second || first.arms.length !== 3 || second.arms.length !== 3) continue;
    const length = Math.hypot(edge.a.x - edge.b.x, edge.a.z - edge.b.z);
    const left = length - first.radius - second.radius;
    if (left >= 2 || left < sharedSpan - 2 * spareMouth) continue;
    // Do not retune a member of a larger short-link group. In particular
    // a second unusable connection is not evidence of another free mouth.
    if ([first, second].some(n => n.arms.some(({ run, toward }) => {
      if (run === edge) return false;
      const next = nodes.get(station(toward));
      return Math.hypot(toward.x - n.p.x, toward.z - n.p.z) -
        n.radius - (next?.radius ?? 0) < 2;
    }))) continue;
    const along = heading(edge.a, edge.b);
    /**
     * @param node - One of the two signed junctions.
     * @param direction - Bearing toward the other junction.
     * @returns Side of its strictly local feeder, in the original shared
     * bearing. A skew, feeder on the same side, or width taper is left to
     * the standard junction assembly.
     */
    function side(node: Junction, direction: number) {
      if (node.arms.some(a => !a.run.hard || a.run.overRiver || a.run.use || a.run.transitOnly))
        return;
      const chosen = node.arms.find(a => a.run === edge);
      const other = node.arms.find(a => a.run !== edge && a.run.source === edge.source &&
        a.run.width === edge.width && turn(a.angle, direction) >= Math.PI - alignment);
      const feeder = node.arms.find(a => a !== chosen && a !== other);
      if (!chosen || !other || !feeder || feeder.run.source === edge.source ||
          feeder.run.width >= edge.width || Math.abs(turn(feeder.angle, direction) - Math.PI / 2) > alignment)
        return;
      return Math.sign(Math.sin(feeder.angle - along));
    }
    const a = side(first, along), b = side(second, along + Math.PI);
    if (a === undefined || b === undefined || a === b || !eligible(edge, first, second)) continue;
    const shorten = (sharedSpan - left) / 2;
    changes.push({ first, second, shorten });
    for (const node of [first, second]) claims.set(node, (claims.get(node) ?? 0) + 1);
  }
  for (const { first, second, shorten } of changes) {
    if (claims.get(first) !== 1 || claims.get(second) !== 1) continue;
    first.radius -= shorten;
    second.radius -= shorten;
  }
}
