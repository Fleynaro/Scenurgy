// Private CPU prototype. Neither generation output nor Babylon imports this module.
import type { House } from "../parameters";
import { apertureRuns, threshold, type WindowRun } from "./schedule";

export { threshold } from "./schedule";

/** Bounded front-row projection used only for the survey experiment. */
export type EntryChart =
  | {
      /** No completed front threshold was requested on this floor. */
      readonly kind: "missing";
    }
  | {
      /** No truncated chart: old regular glazing can only be used outside the door. */
      readonly kind: "overflow";
      /** Exact number of qualifying native runs, for coverage diagnostics. */
      readonly count: number;
    }
  | {
      /** Complete native schedule for this row, even if it has zero windows. */
      readonly kind: "chart";
      /** Signed wall-local clearance protected from any window, in metres. */
      readonly clear: readonly [number, number];
      /** Complete, ordered runs; length is bounded by the chart budget. */
      readonly runs: readonly WindowRun[];
    };

/** Independent grids on either side of one ordinary public threshold. */
const limit = 2;

/**
 * @param clear - Known native doorway exclusion in signed wall-local metres.
 * @param runs - All native glazing runs, before any projection capacity is applied.
 * @returns A complete row or explicit fallback. Never retain only the first two.
 */
export function boundedEntryChart(
  clear: readonly [number, number] | undefined,
  runs: readonly WindowRun[],
): EntryChart {
  if (!clear) return { kind: "missing" };
  if (runs.length > limit) return { kind: "overflow", count: runs.length };
  return { kind: "chart", clear, runs };
}

/**
 * @param p - Admitted native recipe, not a world planner description.
 * @param floor - Zero-based walking floor.
 * @returns Completed entry chart, absent entry, or explicit overflow. No meshes
 * or material channels are allocated and no private rooms are fabricated.
 */
export function entryChart(p: House, floor: number): EntryChart {
  if (!Number.isInteger(floor) || floor < 0 || floor >= p.floors || p.unfinished > 0)
    return { kind: "missing" };
  if (!threshold(p, "front", floor)) return { kind: "missing" };
  const { entry, runs } = apertureRuns(p, "front", floor);
  return boundedEntryChart(entry?.clear, runs);
}

/**
 * @param chart - Optional exact row chart in the provider's own +X facade frame.
 * @param u - Horizontal position in signed native wall-local metres.
 * @param clear - Optional independently known doorway guard for a missing or overflow row.
 * @returns True for a rough glazed cut; false for a solid/door interval;
 * undefined to defer to the old grid outside known clearance. Unknown exact
 * chart and unknown clearance cannot prove that there is no false window.
 */
export function frontGlazing(
  chart: EntryChart | undefined,
  u: number,
  clear?: readonly [number, number],
): boolean | undefined {
  const guarded = chart?.kind === "chart" ? chart.clear : clear;
  if (guarded && u >= guarded[0] && u <= guarded[1]) return false;
  if (chart?.kind !== "chart") return;
  for (const { lo, hi, count, width } of chart.runs) {
    if (u < lo || u > hi) continue;
    const step = (hi - lo) / count;
    const i = Math.min(count - 1, Math.floor((u - lo) / step));
    const centre = lo + (i + 0.5) * step;
    return u >= centre - width * 0.5 && u <= centre + width * 0.5;
  }
  return false;
}
