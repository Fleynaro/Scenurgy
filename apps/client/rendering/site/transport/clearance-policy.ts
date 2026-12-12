import { freezeData } from "@scenurgy/contracts";
import type {
  GroundedDistrictRequest,
  GroundedDistrictSurvey,
} from "@scenurgy/settlement-pack/transport/grounded-district";
import type { BearingClearance } from "@scenurgy/settlement-pack/transport/bearing";
import { deckEnvelope, type RoadClearanceProfile, type RoadClearanceRead } from "./clearance";
import { readRoadClearance, roadSourceLeaseCurrent, type RoadSource } from "./source";

const axes = [0, 1, 2] as const;
type Unknown = Extract<RoadClearanceRead, { kind: "Unknown" }>;
type PreparedRoadClearance =
  | Unknown
  | {
      readonly kind: "Prepared";
      readonly survey: GroundedDistrictSurvey;
    };

/** @param a - Measured deck enclosure. @param b - Protected whole obstacle or traffic enclosure.
 * @returns True unless one axis separates them. Exact external tangencies are allowed. */
function overlaps(a: BearingClearance, b: BearingClearance) {
  return axes.every((k) => a.minMm[k] < b.maxMm[k] && a.maxMm[k] > b.minMm[k]);
}

/** @param source - Opaque original Site receipt in this exact journal revision.
 * @param demand - Detached finite road request. Elevation policy still belongs to its author.
 * @param base - Independently installed land and footing providers and existing constraints.
 * @param window - Explicit covered XZ region, in signed page-local mm.
 * @param signal - Planner operation lifetime. @returns A conservative preflight for elevated
 * stock and actual protected volumes for pier validation. Scope or excess ambiguity stays
 * unknown. Does not establish a bed, authorize new stock or promise a turn or clearance
 * outside the given page. Same-grade attachment needs its own measured transition verifier. */
export function withMeasuredRoadClearance(
  source: RoadSource,
  demand: GroundedDistrictRequest,
  base: GroundedDistrictSurvey,
  window: Pick<RoadClearanceProfile, "minMm" | "maxMm">,
  signal?: AbortSignal,
): PreparedRoadClearance {
  signal?.throwIfAborted();
  if (source.frame !== demand.frame) return { kind: "Unknown", reason: "Scope" };
  const { headroomMm } = demand;
  const { minMm, maxMm } = freezeData(structuredClone(window));
  const evidence = readRoadClearance(source, { minMm, maxMm, headroomMm });
  if (evidence.kind !== "Measured") return evidence;
  const protectedSpace = freezeData([
    ...structuredClone(base.protectedSpace ?? []),
    ...evidence.regions.map(({ minMm, maxMm }) => ({ minMm, maxMm })),
  ]);
  if (protectedSpace.length > 48) return { kind: "Unknown", reason: "BudgetExceeded" };
  return {
    kind: "Prepared",
    survey: {
      ...base,
      protectedSpace,
      admits(network) {
        signal?.throwIfAborted();
        if (
          !roadSourceLeaseCurrent(source) ||
          network.frame !== evidence.frame ||
          network.headroomMm !== headroomMm ||
          !base.admits(network)
        )
          return false;
        for (const { mesh } of [...network.links, ...(network.junctions ?? [])]) {
          signal?.throwIfAborted();
          for (const stream of [mesh.geometry, mesh.collision]) {
            const hull = deckEnvelope(stream);
            // A partially visible deck is never accepted. The broad terrain upper bound
            // may decline a possible profile; the planner can try a different height.
            if (
              !hull ||
              hull.minMm[0] < minMm[0] ||
              hull.maxMm[0] > maxMm[0] ||
              hull.minMm[2] < minMm[1] ||
              hull.maxMm[2] > maxMm[1] ||
              hull.minMm[1] < evidence.terrainCeilingMm ||
              protectedSpace.some((region) => overlaps(hull, region))
            )
              return false;
          }
        }
        return roadSourceLeaseCurrent(source);
      },
    },
  };
}
