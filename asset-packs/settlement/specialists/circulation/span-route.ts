import type { DurableId } from "@scenurgy/contracts";
import type { OperationObservation } from "@scenurgy/telemetry";
import { meshLimits, readFaces } from "@scenurgy/generation/routes/mesh";
import type { Point } from "@scenurgy/generation/routes/mesh";
import { crossingRouteProfile as p } from "./route-contract";
import type {
  CrossingRouteInput,
  CrossingRouteLayer,
  CrossingRouteObserver,
  CrossingRouteResult,
} from "./route-contract";
import { surveyStructure } from "./route-support";
import { surveyCrossedWater } from "./route-water";

export { crossingRouteProfile } from "./route-contract";
export type {
  CrossingRouteInput,
  CrossingRouteLayer,
  CrossingRouteObserver,
  CrossingRouteResult,
  CrossingRouteVerified,
} from "./route-contract";

/** @param layer - One owner; incomplete external materializations can omit it.
 * @param frame - Authorized physical frame, independent of the submitted geometry.
 * @returns Whether this layer may participate in a frame-local proof. */
function inFrame(
  layer: CrossingRouteLayer | undefined,
  frame: DurableId,
): layer is CrossingRouteLayer {
  return layer?.frame === frame;
}

/** @param input - Final independently owned street/bridge buffers, pose and surveyed physical water.
 * @param signal - Cooperative cancellation. Aborts throw; never downgrade an abort into a rejection.
 * @returns A measured, exact bank-to-bank geometric witness, or the first unsupported property
 * and the stream on which it failed. Sizes describe the finite survey only; there is no claim
 * of dynamics, material strength, runtime residency or navigation for an arbitrary actor. */
function measured(
  input: CrossingRouteInput | undefined,
  signal?: AbortSignal,
): CrossingRouteResult {
  const anchor = input?.anchor;
  if (
    !anchor ||
    !anchor.frame ||
    ![anchor.westMm, anchor.floorMm, anchor.centerZmm].every(
      (n) => Number.isSafeInteger(2 * n) && Math.abs(n) <= 65_536_000,
    )
  )
    return { kind: "Rejected", reason: "InvalidFrame" };
  const origin: Point = [2 * anchor.westMm, 2 * anchor.floorMm, 2 * anchor.centerZmm];
  const wetWidthM = surveyCrossedWater(input, origin);
  if (typeof wetWidthM !== "number")
    return { kind: "Rejected", reason: wetWidthM, stream: "water" };
  for (const owner of ["west", "deck", "east"] as const) {
    const layer = input[owner];
    if (!inFrame(layer, anchor.frame)) return { kind: "Rejected", reason: "InvalidFrame", owner };
    for (const stream of ["geometry", "collision"] as const) {
      signal?.throwIfAborted();
      // The mesh decoder bounds buffers before allocation and uses referenced indices only for
      // triangles. An unattached point at a seam, or valid geometry on the opposite stream,
      // therefore cannot complete the proof of a malformed proposal.
      const faces = readFaces(layer[stream], origin);
      if (typeof faces === "string") return { kind: "Rejected", reason: faces, stream, owner };
      const reason = surveyStructure(faces, owner, signal);
      if (reason) return { kind: "Rejected", reason, stream, owner };
    }
  }
  signal?.throwIfAborted();
  const ticks = meshLimits.ticksPerMetre;
  return {
    kind: "Verified",
    spanM: (p.eastJoint - p.westJoint) / ticks,
    routeLengthM: (p.eastEnd - p.westStart) / ticks,
    supportWidthM: (2 * p.clearHalfWidth) / ticks,
    clearWidthM: (2 * p.clearHalfWidth) / ticks,
    headroomM: p.headroom / ticks,
    wetWidthM,
    westJoinMm: anchor.westMm,
    eastJoinMm: anchor.westMm + p.eastJoint / 2,
  };
}

/** Verify the *joined* crossing independently of provider names, part IDs, and claimed bounds.
 * @param input - A complete site/deck submission; missing, non-canonical, or over-budget inputs
 * are not positive evidence. The separate site verifier retains authority over the terrain/bank.
 * @param signal - Optional cancellation fence; a cancellation cannot publish an affirmative witness.
 * @param observe - Best-effort aggregated OpenTelemetry span, never one event per triangle.
 * @returns Bounded measured clearance and owner-specific joins or a diagnostic refusal. */
export function verifyCrossingRoute(
  input: CrossingRouteInput | undefined,
  signal?: AbortSignal,
  observe?: CrossingRouteObserver,
): CrossingRouteResult {
  signal?.throwIfAborted();
  let span: Pick<OperationObservation, "finish"> | undefined;
  try {
    span = observe?.("transport.crossing.verify_route");
  } catch {
    /* An offline exporter is not a broken bridge. */
  }
  let result: CrossingRouteResult | undefined;
  try {
    signal?.throwIfAborted();
    result = measured(input, signal);
    return result;
  } finally {
    try {
      span?.finish(
        signal?.aborted ? "cancelled" : result?.kind === "Verified" ? "ok" : "error",
        result?.kind === "Rejected" ? result.reason : result?.kind,
      );
    } catch {
      /* Preserve the measured result or original cancellation. */
    }
  }
}
