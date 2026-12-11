import { checkStairAnchor, hallStairProfile, hallStairVersion, observeStair } from "./profile";
import type {
  HallStairOptions,
  HallStairRequest,
  HallStairTread,
  HallStairVerification,
  VerifiedHallStair,
} from "./profile";
import { readStairLayer, record } from "./readback";

/** @param treads - Measured in world-frame millimetres. @param floorMm - Lower footprint's datum.
 * @returns The static flight metrics only when every neighboring going/rise connects and all
 * strips have the same measured clear support width; no ceiling or runtime readiness is implied. */
function measureFlight(
  treads: readonly HallStairTread[],
  floorMm: number,
): VerifiedHallStair | undefined {
  const first = treads[0],
    landing = treads.at(-1);
  if (!first || !landing || treads.length < 2) return;
  const riseMm = first.yMm - floorMm,
    goingMm = first.toXmm - first.fromXmm,
    clearWidthMm = first.maxZmm - first.minZmm;
  // These are the Stage 1 reference walker bounds. This fixture does not prove that arbitrary
  // stairs that exceed them are impossible for every actor.
  if (riseMm < 150 || riseMm > 200 || goingMm < 250 || goingMm > 320 || clearWidthMm < 700) return;
  let x = first.fromXmm,
    y = floorMm;
  for (const t of treads) {
    if (
      t.fromXmm !== x ||
      t.yMm - y !== riseMm ||
      t.minZmm !== first.minZmm ||
      t.maxZmm !== first.maxZmm ||
      (t !== landing && t.toXmm - t.fromXmm !== goingMm)
    )
      return;
    x = t.toXmm;
    y = t.yMm;
  }
  const landingDepthMm = landing.toXmm - landing.fromXmm;
  if (landingDepthMm < 700) return;
  return {
    kind: "Verified",
    riserCount: treads.length,
    riseMm,
    goingMm,
    clearWidthMm,
    landingDepthMm,
    totalRiseMm: landing.yMm - floorMm,
    treads,
  };
}

/** Check the independently owned visible and physical surfaces; neither labels nor matching buffer
 * lengths prove support. Missing data is rejection of THIS candidate, not a proof of global infeasibility.
 * @param request - Authoritative hall anchor. @param stair - Untrusted detached worker result.
 * @param options - Optional aggregate OTel observation, isolated from the certificate.
 * @returns Step/landing dimensions measured from complete boundary triangles in both representations. */
export function verifyHallStair(
  request: HallStairRequest,
  stair: unknown,
  options: HallStairOptions = {},
): HallStairVerification {
  const span = observeStair(options, "settlement.hall_stair.verify");
  let result: HallStairVerification = { kind: "Rejected", reason: "Provenance" };
  try {
    checkStairAnchor(request);
    if (!record(stair) || stair.version !== hallStairVersion || stair.frame !== request.frame)
      return result;
    const render = readStairLayer(stair, true, request);
    if (!render) return (result = { kind: "Rejected", reason: "RenderBoundary" });
    const contact = readStairLayer(stair, false, request);
    if (!contact) return (result = { kind: "Rejected", reason: "ContactBoundary" });
    const metrics = measureFlight(contact, request.floorMm);
    if (
      !metrics ||
      metrics.riserCount !== hallStairProfile.rises ||
      render.some((t, i) => {
        const c = contact[i];
        return (
          !c ||
          c.fromXmm !== t.fromXmm ||
          c.toXmm !== t.toXmm ||
          c.yMm !== t.yMm ||
          c.minZmm !== t.minZmm ||
          c.maxZmm !== t.maxZmm
        );
      })
    )
      return (result = { kind: "Rejected", reason: "Flight" });
    return (result = metrics);
  } finally {
    try {
      span?.finish(
        result.kind === "Verified" ? "ok" : "error",
        result.kind === "Verified" ? "Verified" : result.reason,
        result.kind === "Verified"
          ? {
              "scenurgy.hall_stair.risers": result.riserCount,
              "scenurgy.hall_stair.rise_mm": result.totalRiseMm,
            }
          : {},
      );
    } catch {
      /* Telemetry must not invalidate a verified staircase. */
    }
  }
}
