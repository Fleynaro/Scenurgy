import { canonicalJson, parseSymbol } from "@scenurgy/contracts";
import {
  SubtractiveVolumeBuilder,
  subtractiveVolumeVersion,
  verifyTerrainWalk,
} from "@scenurgy/nature-pack";
import type { SubtractiveVolume, TerrainPortal, VolumeSurface } from "@scenurgy/nature-pack";
import { measuredEnvelope, stripAt } from "./parts";
import type { PartPose, PartProvider, PartReadback, PartSize } from "./parts";
import { gapSquared, levelDatum } from "./survey";
import type { ConstructionSurvey, SurveyObserver } from "./survey";

/** All independent supplies in this edition use the existing 125 mm pavement
 * finish over the measured terrain. One cell of the rock cut is 0.5 m. A
 * 375 mm embed prevents a floating plinth; it does not excavate the live
 * terrain tile or promote an unobserved surface to a foundation. */
const cellMm = 500,
  finishMm = 125;
const outside = 4,
  headroom = 5,
  roof = 2,
  cheek = 2;
const builder = new SubtractiveVolumeBuilder();

/** @param at - West edge of the approach. @param size - Requested clear
 * track, not the volume envelope. @returns 1 m solid shoulders on both
 * sides plus 1 m of clear overrun and a 0.5 m terminal rock wall. */
function bounds(at: PartPose, size: PartSize) {
  return stripAt(at, size.length + 3 * cellMm, size.width + 2 * cheek * cellMm);
}

/** @param at - Candidate finished approach centre in frame mm.
 * @param size - Measurable walking width and length. @param rise - Pinned
 * ledge rise above local pavement. @param survey - Complete frame inventory.
 * @param signal - Bounded work fence.
 * @returns The writer-reconstructible field, not a mesh-generated licence.
 * The terrain fingerprint names the actual source grid. The installation
 * and binding separately pin the design, requested size, placement and mesh.
 *
 * Keep the first two metres open to the sky; then cut one passage through
 * a solid with at least one metre of overhead cover. Walkers can stand at
 * the last declared station, rather than terminating inside a rear wall. */
function excavation(
  at: PartPose,
  size: PartSize,
  rise: number,
  survey: ConstructionSurvey,
  signal: AbortSignal,
) {
  signal.throwIfAborted();
  const length = size.length / cellMm,
    width = size.width / cellMm,
    floor = 1 + rise / cellMm;
  // This edition deliberately fits the shared route reader's 4096 triangle
  // ceiling as well as the Nature solid and the frame's bounded ground query.
  if (
    ![length, width, floor].every(Number.isSafeInteger) ||
    length < outside + 3 ||
    length > 16 ||
    width < 3 ||
    width > 6 ||
    floor < 1 ||
    floor > 9 ||
    !survey.grid.protectedComplete ||
    !survey.access.waterComplete
  )
    return;
  const pad = bounds(at, size);
  if (survey.grid.protected.some((w) => gapSquared(pad, w) === 0)) return;
  const ground = levelDatum(survey, pad, signal);
  if (ground === undefined) return;
  const x = length + 3,
    z = width + 2 * cheek,
    height = floor + headroom + roof;
  const field: SubtractiveVolume = {
    frame: survey.grid.frame,
    sourcePin: survey.grid.sourceDigest,
    originMm: [at.x, ground + finishMm - cellMm, pad.minZmm],
    cellMm,
    size: [x, height, z],
    columns: Array.from({ length: x * z }, (_, i) => (i % x < outside ? floor : height)),
    voids: [{ min: [outside, floor, cheek], max: [length + 2, floor + headroom, cheek + width] }],
    // All protected water was excluded from the *entire* footprint above.
    // Frame reservations and unrelated solids are checked by the coordinator
    // against these same outer limits before and after materialization.
    protected: [],
    protectedComplete: true,
  };
  const walk: TerrainPortal = {
    axis: "x",
    direction: 1,
    gate: outside,
    outsideCells: outside,
    insideCells: length - outside,
    acrossMin: cheek,
    widthCells: width,
    floor,
    headroomCells: headroom,
  };
  return { field, walk };
}

/** @param part - Recovered or newly proposed cut. @param signal - Cancellation fence.
 * @returns A signed walking interval only after the actual visible and
 * welded contact boundaries independently match the solid, including the
 * buried route behind its opening. This is geometric evidence, not permission
 * to cut terrain; fitsCut checks the independent land grant as well. */
export function remeasureRockWalk(part: PartReadback, signal: AbortSignal) {
  const run = part.run,
    cut = run?.cut,
    mesh = part.mesh;
  if (
    !run ||
    !cut ||
    !mesh ||
    mesh.frame !== part.frame ||
    cut.field.frame !== part.frame ||
    run.proof ||
    run.crossesWater
  )
    return;
  const result = verifyTerrainWalk(cut.field, cut.walk, mesh, { signal });
  if (
    result.kind !== "Verified" ||
    result.axis !== "x" ||
    result.direction !== 1 ||
    result.fromMm[0] !== run.start ||
    result.toMm[0] !== run.end ||
    result.fromMm[2] !== run.z ||
    result.metrics.floorMm !== part.floor ||
    result.metrics.clearWidthMm !== run.width ||
    result.metrics.minCoverMm < roof * cellMm ||
    result.metrics.headroomMm < headroom * cellMm
  )
    return;
  return result;
}

/** @param part - Candidate or rehydrated geometry. @param at - Authorized frame pose.
 * @param size - Chosen width and approach-to-interior length. @param rise - Catalog pin.
 * @param survey - Current measured substrate. @param signal - Cancellation fence.
 * @returns Whether the whole physical field matches an independently derived
 * grant, not just the aperture at the neighbour's end of the route. */
export function fitsCut(
  part: PartReadback,
  at: PartPose,
  size: PartSize,
  rise: number,
  survey: ConstructionSurvey,
  signal: AbortSignal,
) {
  const exact = excavation(at, size, rise, survey, signal);
  if (
    !exact ||
    !part.mesh ||
    !part.run?.cut ||
    canonicalJson(exact) !== canonicalJson(part.run.cut) ||
    !remeasureRockWalk(part, signal)
  )
    return false;
  const actual = measuredEnvelope(part.mesh);
  return (
    actual.top === part.top &&
    actual.bottom === part.bottom &&
    canonicalJson(actual.footprint) === canonicalJson(part.footprint)
  );
}

/** @param namespace - Independent publisher, not a circulation keyword.
 * @param riseMm - Platform rise above the dry finish in half-metre steps.
 * @returns A terminal level-run supply for prepareCirculationSupplier. A
 * through road cannot borrow a fictitious departure beyond the back wall. */
export function rockWalkProvider(namespace: string, riseMm = 0): PartProvider {
  if (!Number.isSafeInteger(riseMm) || riseMm % cellMm || riseMm < 0 || riseMm > 4000)
    throw RangeError("Unsupported rock approach elevation");
  return {
    id: parseSymbol(namespace + ":cut", ""),
    type: parseSymbol(namespace + ":CoveredRun", ""),
    label: "Dry approach into a covered rock passage",
    interfaces: ["circulation:Run"],
    version: subtractiveVolumeVersion + "/dry-bench/v1",
    terrainRiseMm: riseMm,
    size: { length: 6000, width: 2000 },
    parameters: ["length", "width"],
    cost: 3,
    ports: () => ({ arrival: 0 }),
    envelope: bounds,
    measure(at, size, survey, signal, observe?: SurveyObserver) {
      const cut = excavation(at, size, riseMm, survey, signal);
      if (!cut) return;
      const options = { signal, ...(observe && { observe }) };
      const built = builder.build(cut.field, options);
      if (built.kind !== "Built") return;
      const mesh: VolumeSurface = built.mesh;
      const proof = verifyTerrainWalk(cut.field, cut.walk, mesh, options);
      if (proof.kind !== "Verified") return;
      return {
        ...measuredEnvelope(mesh),
        frame: mesh.frame,
        mesh,
        floor: proof.metrics.floorMm,
        run: {
          start: proof.fromMm[0],
          end: proof.toMm[0],
          width: proof.metrics.clearWidthMm,
          z: proof.fromMm[2],
          crossesWater: false,
          cut,
        },
      };
    },
  };
}
