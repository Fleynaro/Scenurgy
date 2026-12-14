import { freezeData } from "@scenurgy/contracts";
import {
  isClosedIndexedShell,
  readFaces,
  shellAboveOccupiedPatch,
} from "@scenurgy/generation/routes/mesh";
import type { RampLayer } from "@scenurgy/generation/routes/ramp";
import type {
  GroundedDistrictRequest,
  GroundedDistrictSurvey,
} from "@scenurgy/settlement-pack/transport/grounded-district";
import type { BearingClearance } from "@scenurgy/settlement-pack/transport/bearing";
import {
  deckEnvelope,
  type RoadClearanceProfile,
  type RoadClearanceRead,
  type MeasuredRoadClearance,
} from "./clearance";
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

// Stock graded slabs have twelve indexed triangles. Reserve bounded room for
// another triangulation without shifting any overall survey budget.
const maxRefinedFaces = 128;
function hasValidPrism(box: BearingClearance) {
  return axes.every(
    (k) =>
      [box.minMm[k], box.maxMm[k]].every((v) => Number.isSafeInteger(v) && Math.abs(v) <= 64000) &&
      box.minMm[k] < box.maxMm[k],
  );
}

/** Keep the broad rejection for other shapes. For a registered ramp, six
 * metres of altitude away from a traffic column are irrelevant to that
 * column. Require complete closed actual streams and exact local evidence
 * over *every* potentially crossed protected prism. */
function aboveProtected(mesh: RampLayer, boxes: readonly BearingClearance[], signal?: AbortSignal) {
  for (const stream of [mesh.geometry, mesh.collision]) {
    signal?.throwIfAborted();
    if (stream.indices.length / 3 > maxRefinedFaces) return false;
    const faces = readFaces(stream, [0, 0, 0]);
    if (typeof faces === "string" || !isClosedIndexedShell(faces)) return false;
    for (const box of boxes) {
      signal?.throwIfAborted();
      if (
        !hasValidPrism(box) ||
        !shellAboveOccupiedPatch(
          faces,
          {
            x0: 2 * box.minMm[0],
            x1: 2 * box.maxMm[0],
            z0: 2 * box.minMm[2],
            z1: 2 * box.maxMm[2],
          },
          2 * box.maxMm[1],
        )
      )
        return false;
    }
  }
  return true;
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
  const ownedWindow = freezeData(structuredClone(window));
  const measured = readRoadClearance(source, { ...ownedWindow, headroomMm: demand.headroomMm });
  if (measured.kind !== "Measured") return measured;
  return withRoadClearanceEvidence(
    measured,
    () => roadSourceLeaseCurrent(source),
    demand,
    base,
    ownedWindow,
    signal,
  );
}

/** Same independent deck/ramp and footing checks for a complete current
 * indexed survey, not a second coordinator. The host supplies the measured
 * boxes and the lifetime of the actual source, never omitted coverage. */
export function withRoadClearanceEvidence(
  evidence: MeasuredRoadClearance,
  current: () => boolean,
  demand: GroundedDistrictRequest,
  base: GroundedDistrictSurvey,
  window: Pick<RoadClearanceProfile, "minMm" | "maxMm">,
  signal?: AbortSignal,
): PreparedRoadClearance {
  if (evidence.frame !== demand.frame || !current()) return { kind: "Unknown", reason: "Scope" };
  const { headroomMm } = demand;
  const { minMm, maxMm } = freezeData(structuredClone(window));
  const protectedSpace = freezeData([
    ...structuredClone(base.protectedSpace ?? []),
    ...evidence.regions.map(({ minMm, maxMm }) => ({ minMm, maxMm })),
  ]);
  if (protectedSpace.length > 48) return { kind: "Unknown", reason: "BudgetExceeded" };
  const graded = new Set(
    demand.corridors.filter(({ lane }) => lane.mode === "ramp").map(({ lane }) => lane.id),
  );
  const letsPass = (mesh: RampLayer, ramp: boolean) => {
    signal?.throwIfAborted();
    const geometry = deckEnvelope(mesh.geometry),
      collision = deckEnvelope(mesh.collision);
    for (const hull of [geometry, collision])
      if (
        !hull ||
        hull.minMm[0] < minMm[0] ||
        hull.maxMm[0] > maxMm[0] ||
        hull.minMm[2] < minMm[1] ||
        hull.maxMm[2] > maxMm[1] ||
        hull.minMm[1] < evidence.terrainCeilingMm
      )
        return false;
    if (!geometry || !collision) return false;
    let boxes: BearingClearance[] | undefined;
    for (const region of protectedSpace) {
      if (!overlaps(geometry, region) && !overlaps(collision, region)) continue;
      if (!ramp) return false;
      (boxes ??= []).push(region);
    }
    if (!boxes) return true; // Legacy exact broad-phase acceptance.
    return (
      axes.every(
        (k) => geometry.minMm[k] === collision.minMm[k] && geometry.maxMm[k] === collision.maxMm[k],
      ) && aboveProtected(mesh, boxes, signal)
    );
  };
  return {
    kind: "Prepared",
    survey: {
      ...base,
      protectedSpace,
      admits(network) {
        signal?.throwIfAborted();
        if (
          !current() ||
          network.frame !== evidence.frame ||
          network.headroomMm !== headroomMm ||
          !base.admits(network)
        )
          return false;
        if (
          !network.links.every(({ id, mesh, mode }) =>
            letsPass(mesh, mode === "ramp" && graded.has(id)),
          ) ||
          !(network.junctions ?? []).every(({ mesh }) => letsPass(mesh, false))
        )
          return false;
        return current();
      },
    },
  };
}
