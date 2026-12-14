import {
  buildCrossingDeck,
  crossingDeckProfile,
  verifyCrossingDeck,
  type CrossingDeck,
} from "../../../crossing-deck";
import {
  materializeLevelPavement,
  verifyLevelPavement,
  type LevelPavement,
} from "../../../infrastructure/level-pavement";
import {
  refuse,
  spanningDeckAccessVersion,
  strip,
  supportedPavementAccessVersion,
} from "./contract";
import type { AccessObserver, AccessPassage, AccessResult, AccessSurvey } from "./contract";
import { admitMaterialBounds } from "./proof";
import { inspectSite, levelBearing, spanClearance } from "./survey";

// Independently installed materializers share the same admission and survey contract.
export {
  spanningDeckAccessVersion,
  supportedPavementAccessVersion,
  refuse,
  strip,
} from "./contract";
export { admitMaterialBounds } from "./proof";
export { inspectSite, levelBearing, spanClearance } from "./survey";
export type {
  AccessObserver,
  AccessPassage,
  AccessProof,
  AccessReason,
  AccessRefusal,
  AccessResult,
  AccessSurvey,
} from "./contract";

/** Both pinned materializers put the finished access surface 125 mm above the supporting ground.
 * This finite choice joins independently produced passages, not a universal architectural law. */
const finishOffsetMm = 125;

/** @param operation - Stable specialist name, never a seed, path, role ID or scene.
 * @param signal - Cooperative cancellation; cancellation cannot produce a verified fragment.
 * @param observe - Optional best-effort OpenTelemetry/log hook owned by the coordinator.
 * @param run - Bounded synchronous CPU work on independently captured inputs.
 * @returns The unchanged outcome; a failed exporter cannot alter selection or suppress a refusal. */
function observed<M>(
  operation: string,
  signal: AbortSignal | undefined,
  observe: AccessObserver | undefined,
  run: () => AccessResult<M>,
): AccessResult<M> {
  signal?.throwIfAborted();
  let span: ReturnType<AccessObserver> | undefined, result: AccessResult<M> | undefined;
  try {
    span = observe?.(operation);
  } catch {
    /* Offline instrumentation carries no authority. */
  }
  try {
    result = run();
    signal?.throwIfAborted();
    return result;
  } finally {
    try {
      span?.finish(
        signal?.aborted ? "cancelled" : result?.kind === "Verified" ? "ok" : "error",
        signal?.aborted
          ? "Cancelled"
          : result?.kind === "Verified"
            ? "Verified"
            : (result?.reason ?? "InternalError"),
        result?.kind === "Verified"
          ? {
              "scenurgy.access.bearings": result.proof.bearings.length,
              "scenurgy.access.width_mm": result.proof.clearWidthMm,
            }
          : {},
      );
    } catch {
      /* Keep the actual physical or cancellation outcome. */
    }
  }
}

/** @param passage - A required axis/extent and minimum width, not a choice of scenario.
 * @param survey - Pinned complete water inventory and actual ground against which to fit paving.
 * @param signal - Optional cooperative cancellation. @param observe - Optional host tracing.
 * @returns A closed, independently checked stone slab on the *whole* dry substrate, or no geometry.
 * Minimum width permits rounding upward to 125 mm per shoulder; endpoints never drift or snap. */
export function realizeSupportedPavement(
  passage: AccessPassage,
  survey: AccessSurvey,
  signal?: AbortSignal,
  observe?: AccessObserver,
): AccessResult<LevelPavement> {
  return observed("spatial.access.supported_pavement", signal, observe, () => {
    const width = Math.ceil(passage.minWidthMm / (2 * finishOffsetMm)) * 2 * finishOffsetMm;
    const footprint = strip(passage, width);
    const site = inspectSite(passage, footprint, survey, signal);
    if (site.kind !== "Surveyed") return site;
    const ground = levelBearing(site, footprint);
    if (typeof ground !== "number") return ground;
    const at = { frame: passage.frame, footprint, groundMm: ground, thicknessMm: finishOffsetMm };
    const mesh = materializeLevelPavement(at);
    if (!mesh) return refuse("Unknown", "ProviderDomain");
    // The independent decoder checks every oriented face, stone slot, and welded contact solid,
    // not just a bounding box or the constructor's declared width.
    if (!verifyLevelPavement(at, mesh)) return refuse("Rejected", "MaterialOrContact");
    return admitMaterialBounds(mesh, passage, survey, {
      footprint,
      bearings: [footprint],
      waters: site.waters,
      version: supportedPavementAccessVersion,
      groundMm: ground,
      floorMm: at.groundMm + at.thicknessMm,
      clearWidthMm: width,
    });
  });
}

/** @param passage - Same abstract axis, width and endpoint contract as the supported slab.
 * @param survey - Actual substrate and verified current water; a deck does not require a named
 * river, and a gap does not authorize a footing inside it. @param signal - Optional cancellation.
 * @param observe - Optional aggregate tracing, never World authority.
 * @returns The pinned two-bearing structure only if *both* bearings have one dry level datum,
 * terrain never rises through its riding envelope, and water clears its measured suspended depth. */
export function realizeSpanningDeck(
  passage: AccessPassage,
  survey: AccessSurvey,
  signal?: AbortSignal,
  observe?: AccessObserver,
): AccessResult<CrossingDeck> {
  return observed("spatial.access.spanning_deck", signal, observe, () => {
    const shape = crossingDeckProfile;
    const footprint = strip(passage, shape.overallWidthMm);
    // This catalogue entry cannot stretch its closed rigid solids or its guard spacing. A
    // different deck, landing, orientation or route remains available to the coordinator.
    if (
      passage.endXmm - passage.startXmm !== shape.lengthMm ||
      passage.minWidthMm > shape.clearWidthMm
    )
      return refuse("Rejected", "ProviderDomain");
    const site = inspectSite(passage, footprint, survey, signal);
    if (site.kind !== "Surveyed") return site;
    const west = strip(
        passage,
        shape.overallWidthMm,
        passage.startXmm,
        passage.startXmm + shape.bearingLengthMm,
      ),
      east = strip(
        passage,
        shape.overallWidthMm,
        passage.endXmm - shape.bearingLengthMm,
        passage.endXmm,
      );
    const ground = levelBearing(site, west);
    if (typeof ground !== "number") return ground;
    const far = levelBearing(site, east);
    if (typeof far !== "number") return far;
    if (far !== ground) return refuse("Rejected", "LevelSupport");
    const at = {
      frame: passage.frame,
      westMm: passage.startXmm,
      centerZmm: passage.centerZmm,
      floorMm: ground + finishOffsetMm,
    };
    if (
      ![at.westMm, at.centerZmm, at.floorMm].every(
        (n) =>
          Number.isSafeInteger(n) &&
          Math.abs(n) <= shape.maxAbsAnchorMm &&
          n % shape.anchorQuantumMm === 0,
      )
    )
      return refuse("Unknown", "ProviderDomain");
    // No water label chooses this code path. Assembly, measurements and width are independently
    // bound to the authorized pose in both the visible and native-contact streams.
    const options = observe ? { observe } : {};
    const mesh = buildCrossingDeck(at, options),
      readback = verifyCrossingDeck(at, mesh, options);
    if (
      readback.kind !== "Verified" ||
      readback.lengthMm !== passage.endXmm - passage.startXmm ||
      readback.clearWidthMm < passage.minWidthMm ||
      readback.bearingLengthMm !== shape.bearingLengthMm
    )
      return refuse("Rejected", "MaterialOrContact");
    const denied = spanClearance(site, footprint, ground, at.floorMm - readback.suspendedDepthMm);
    if (denied) return denied;
    return admitMaterialBounds(mesh, passage, survey, {
      footprint,
      bearings: [west, east],
      waters: site.waters,
      version: spanningDeckAccessVersion,
      groundMm: ground,
      floorMm: at.floorMm,
      clearWidthMm: readback.clearWidthMm,
    });
  });
}
