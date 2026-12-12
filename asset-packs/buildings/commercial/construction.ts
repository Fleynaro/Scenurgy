import { compileBuilding } from "../construction";
import { substances } from "./materials";
import type { Commercial } from "./parameters";
import { survey } from "./survey";

/** @param p - Sealed commercial design, including the occupancy switch.
 * @param variation - Feature-scoped unsigned word. @param signal - Worker job fence.
 * @returns One reference contact inventory, ports, pick hierarchy, conservative
 * site bounds and actual per-level budgets. All three schedules use the same
 * openings, alignments and semantic IDs. This step allocates no GPU buffers. */
export function construction(p: Commercial, variation: number, signal?: AbortSignal) {
  return compileBuilding("CommercialBuilding", p, substances(p), (level) =>
    survey(p, variation, level, 0, signal),
  );
}
