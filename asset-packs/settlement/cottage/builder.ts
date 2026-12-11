import { emitPrismBuffers, prismCounts } from "../geometry/prism-mesh";
import type { CottageShell, CottageShellOptions, CottageShellRequest } from "./profile";
import { checkAnchor, cottageShellProfile, cottageShellVersion } from "./profile";

export const cottageCounts = prismCounts(cottageShellProfile.solids);

/** Stateless reference builder; the compute host owns the call, transient buffers and catalog pin. */
export class GableCottageBuilder {
  /** @param request - Exact placement in the parcel survey frame.
   * @param options - Host-owned telemetry parent, isolated from simulation outcomes.
   * @returns Fresh indexed, transferable render and collision meshes, split at a genuine entrance. */
  public build(request: CottageShellRequest, options: CottageShellOptions = {}): CottageShell {
    let span: ReturnType<NonNullable<CottageShellOptions["observe"]>> | undefined,
      built = false;
    try {
      span = options.observe?.("settlement.cottage.build");
    } catch {
      /* diagnostics are optional */
    }
    try {
      checkAnchor(request);
      const buffers = emitPrismBuffers(
        request,
        cottageShellProfile.solids,
        cottageCounts,
        "cottage",
      );
      built = true;
      return { version: cottageShellVersion, frame: request.frame, ...buffers };
    } finally {
      try {
        span?.finish(
          built ? "ok" : "error",
          built ? "Built" : "InvalidShell",
          built
            ? {
                "scenurgy.cottage.parts": cottageShellProfile.solids.length,
                "scenurgy.cottage.triangles": cottageCounts.indices / 3,
              }
            : {},
        );
      } catch {
        /* exporter failure cannot change geometry */
      }
    }
  }
}
/** @param request - West portal centre in frame millimetres. @param options - One optional aggregate span.
 * @returns Actual CPU geometry; this is not a semantic or physics-readiness witness. */
export function buildCottageShell(
  request: CottageShellRequest,
  options?: CottageShellOptions,
): CottageShell {
  return new GableCottageBuilder().build(request, options);
}
