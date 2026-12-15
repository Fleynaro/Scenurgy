import type { XZ } from "../contracts";
import type { Run } from "./district";
import { heading } from "./metric";
/** Coalesce numerical copies of a computed intersection. A micrometre is
 * three orders of magnitude finer than the Director's admitted precision. */
export const station = (p: XZ) =>
  String(Math.round(p.x * 1e6)) + ":" + String(Math.round(p.z * 1e6));
export const turn = (a: number, b: number) =>
  Math.abs(Math.atan2(Math.sin(a - b), Math.cos(a - b)));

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
    n.radius = Math.max(...n.arms.map((a) => a.run.radius)) / Math.tan(gap / 2) + 4.1;
  }
  return nodes;
}
