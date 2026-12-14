import { canonicalHash, parseDurableId, type DurableId, type Vec3 } from "@scenurgy/contracts";
import { covers } from "@scenurgy/generation/routes/coverage";
import { obstructs, respectsPatchHeight } from "@scenurgy/generation/routes/mesh";
import { verifyGradeSlabMouth, verifyPlanarRoadRamp } from "@scenurgy/generation/routes/ramp";
import {
  measureBearingSeat,
  type BearingContributor,
} from "@scenurgy/settlement-pack/transport/bearing";
import {
  selectSupportedSpan,
  type BearingCandidate,
} from "@scenurgy/settlement-pack/transport/bearing-chain";
import { bearingPositions } from "@scenurgy/settlement-pack/transport/bearing-positions";
import { extractBearingSource } from "@scenurgy/settlement-pack/transport/bearing-source";
import { literalFaces, literalScale } from "@scenurgy/settlement-pack/transport/literal-exact";
import { materializeNativeRoadRamp } from "@scenurgy/settlement-pack/transport/native-road-span";
import type { AssetBinding } from "@scenurgy/world";
import { sheetHashes } from "../../rendering/site/transport/streams";
import type { readIndexedRoadSite } from "./grade-replay";
import type { NativeApproachDemand } from "./native-approach-contract";
import { insideDryRoadWindow, measureNativeOverpass } from "./native-overpass-geometry";

type Source = NonNullable<Awaited<ReturnType<typeof readIndexedRoadSite>>>;
/** These are local proof and placement limits, not a structural span rating. */
const maxExaminedFaces = 8192;
const verticalRead = 257 * literalScale;
const maxFootCandidates = 16;
const maxUnsupportedRunMm = 4500;
const footWidthMm = 1000;
const streams = ["geometry", "collision"] as const;

/** @param from - Outer datum. @param to - Upper cut. @param widthMm - Full running width.
 * @param axis - Shared cardinal direction of both upper segments.
 * @returns Exact XZ bounds in both literal-tick and metre forms. */
function footprint(from: Vec3, to: Vec3, widthMm: number, axis: 0 | 2) {
  const half = widthMm / 2;
  const r = {
    x0: (Math.min(from[0], to[0]) - (axis === 0 ? 0 : half)) / 1000,
    x1: (Math.max(from[0], to[0]) + (axis === 0 ? 0 : half)) / 1000,
    z0: (Math.min(from[2], to[2]) - (axis === 2 ? 0 : half)) / 1000,
    z1: (Math.max(from[2], to[2]) + (axis === 2 ? 0 : half)) / 1000,
  };
  return {
    r,
    ticks: {
      x0: r.x0 * literalScale,
      x1: r.x1 * literalScale,
      z0: r.z0 * literalScale,
      z1: r.z1 * literalScale,
    },
  };
}

/** @param source - Independently reopened original terrain, pavement and all occupancies.
 * @param terrain - Its exact permanent World binding. @param owner - New host-assigned owner.
 * @param demand - Requested crossing and single approach. @param signal - F11 solve lifetime.
 * @returns The same atomic geometry group as the base crossing, plus a native graded approach
 * and necessary separately measured supports, or no evidence. Never accepts inferred soil or a
 * new branch into old traffic. The outer end may remain an elevated free edge. */
export async function measureNativeApproach(
  source: Source,
  terrain: AssetBinding,
  owner: DurableId,
  demand: NativeApproachDemand,
  signal: AbortSignal,
) {
  signal.throwIfAborted();
  const { end, approachRunMm, approachDropMm, gradePermille, ...crossingDemand } = demand;
  const { slabMm, upperWidthMm: widthMm, upperHeadroomMm: headroomMm, riseMm } = crossingDemand;
  // Do not build an expensive previous stage if the explicit new grade
  // already cannot be met at either end, even on empty terrain.
  if (approachDropMm * 1000 > approachRunMm * gradePermille) return;
  const crossing = await measureNativeOverpass(source, terrain, owner, crossingDemand, signal);
  if (!crossing) return;
  const { portal, parts: base } = crossing;
  const { frame } = terrain;
  const toMm = portal.along(end * portal.half, portal.bedMm + riseMm);
  const fromMm = portal.along(end * (portal.half + approachRunMm), toMm[1] - approachDropMm);
  const { axis } = portal;
  const { r, ticks } = footprint(fromMm, toMm, widthMm, axis);
  const { plan, sheets, obstructions } = source;
  if (!insideDryRoadWindow(plan, r, true)) return;
  const high = (toMm[1] + headroomMm) / 1000;
  if (
    obstructions.some(
      ({ span }) =>
        span.min[0] < r.x1 &&
        span.max[0] > r.x0 &&
        span.min[2] < r.z1 &&
        span.max[2] > r.z0 &&
        span.min[1] < high,
    )
  )
    return;

  const lowestSoffitMm = fromMm[1] - slabMm;
  if (lowestSoffitMm <= portal.bedMm) return;
  for (const stream of streams) {
    signal.throwIfAborted();
    const earth = literalFaces(sheets.ground[stream], ticks, maxExaminedFaces);
    const paved = literalFaces(sheets.path[stream], ticks, maxExaminedFaces);
    if (typeof earth === "string" || typeof paved === "string") return;
    // Local v1 only admits the complete flat dry approach floor actually seen
    // beneath the span. The two streams and every old paving face stay distinct.
    const bed = (portal.bedMm / 1000) * literalScale;
    const floor = {
      normal: 1,
      sign: 1,
      plane: bed,
      u: 0,
      v: 2,
      u0: ticks.x0,
      u1: ticks.x1,
      v0: ticks.z0,
      v1: ticks.z1,
    } as const;
    if (
      earth.faces.some((face) => !respectsPatchHeight(face, ticks, bed, "atMost")) ||
      covers(earth.faces, floor) !== "Covered" ||
      paved.faces.some((face) =>
        obstructs(face, {
          min: [ticks.x0, -verticalRead, ticks.z0],
          max: [ticks.x1, verticalRead, ticks.z1],
          alongAxis: axis,
          omitUpperX: false,
        }),
      )
    )
      return;
  }
  const built = await materializeNativeRoadRamp(
    {
      frame,
      fromMm,
      toMm,
      widthMm,
      lod: 0,
      section: { lanes: 1, thickness: slabMm / 1000, gradeLimit: gradePermille / 1000 },
    },
    signal,
  );
  if (built.kind !== "Built") return;
  const ramp: BearingContributor = { id: parseDurableId(owner + ":approach", ""), ...built.layer };
  if (
    !verifyGradeSlabMouth(
      base.deck,
      ramp,
      {
        atMm: toMm,
        axis,
        outward: end,
        widthMm,
        depthMm: slabMm,
      },
      signal,
    )
  )
    return;

  const foundation = extractBearingSource(
    { frame, foundationId: terrain.owner, fromMm, toMm, widthMm },
    { id: terrain.owner, frame, kind: "soil", ...sheets.ground },
  );
  if (foundation.kind !== "Patch") return;
  const option = bearingPositions({
    frame,
    deckId: ramp.id,
    foundationId: terrain.owner,
    // The feet meet the actual vertical-depth slab's parallel soffit,
    // not the pavement height or an offset normal inclined into a neighbour.
    start: [fromMm[0], lowestSoffitMm, fromMm[2]],
    end: [toMm[0], toMm[1] - slabMm, toMm[2]],
    widthMm: footWidthMm,
    windows: [{ firstMm: 0, lastMm: approachRunMm }],
    cap: maxFootCandidates,
  });
  if (option.kind !== "Candidates") return;
  const candidates: BearingCandidate[] = [];
  for (const { firstMm, seat } of option.alternatives) {
    const id = parseDurableId(owner + ":approach-bearing-" + String(firstMm), "");
    // Reuse the actual immutable local land crop, never a generated flat plate.
    const got = measureBearingSeat({ id, ...seat }, foundation.foundation, signal, "allow-fine");
    if (got.kind !== "Measured") continue;
    candidates.push({ request: got.request, foundation: foundation.foundation, cost: 0 });
  }
  const supported = selectSupportedSpan(
    {
      deck: ramp,
      fromMm,
      toMm,
      minCount: 2,
      maxGapMm: maxUnsupportedRunMm,
      candidates,
      clearances: [],
    },
    signal,
  );
  if (supported.kind !== "Verified") return;
  const feet = supported.bearings.map(({ stock }) => stock);
  if (
    verifyPlanarRoadRamp(
      ramp,
      [base.deck, ...feet],
      { frame, fromMm, toMm, widthMm, headroomMm, gradePermille },
      signal,
    ).kind !== "Verified"
  )
    return;

  const parts: Record<string, BearingContributor> = { ...base, approach: ramp };
  for (const [i, foot] of feet.entries()) parts["approach.bearing." + String(i)] = foot;
  const fingerprint = await canonicalHash({
    policy: "native-vertical-approach/1",
    priorCrossing: crossing.fingerprint,
    demand,
    fromMm,
    toMm,
    native: built.native.recipe.digest,
    land: await sheetHashes(foundation.foundation),
    seats: supported.bearings.map(({ request, evidence }) => ({ request, evidence })),
    parts: await Promise.all(Object.values(parts).map(sheetHashes)),
  });
  signal.throwIfAborted();
  return { parts, fingerprint };
}
