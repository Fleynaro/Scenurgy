import { emitPrismBuffers, prismCounts } from "../geometry/prism-mesh";
import { checkHallAnchor, hallShellProfile, hallShellVersion } from "./profile";
import type { HallShell, HallShellOptions, HallShellRequest } from "./profile";

export const hallCounts = prismCounts(hallShellProfile.solids);
/** A stateless factory for the pinned two-storey envelope. It cannot touch World or make its own stair. */
export class TwoStoreyHallBuilder {
  /** @param request - Surveyed west threshold and frame for the resulting metre buffers.
   * @param options - Optional parent telemetry factory; errors in telemetry never change geometry.
   * @returns Two independent, freshly allocated render and static collision representations. */
  public build(request: HallShellRequest, options: HallShellOptions = {}): HallShell {
    let span: ReturnType<NonNullable<HallShellOptions["observe"]>> | undefined,
      built = false;
    try {
      span = options.observe?.("settlement.hall_shell.build");
    } catch {
      /* offline exporter */
    }
    try {
      checkHallAnchor(request);
      const output = emitPrismBuffers(request, hallShellProfile.solids, hallCounts, "hall-shell");
      built = true;
      return { version: hallShellVersion, frame: request.frame, ...output };
    } finally {
      try {
        span?.finish(built ? "ok" : "error", built ? "Built" : "InvalidShell", {
          "scenurgy.hall_shell.parts": hallShellProfile.solids.length,
          "scenurgy.hall_shell.triangles": hallCounts.indices / 3,
        });
      } catch {
        /* render and collision output do not depend on a diagnostic sink */
      }
    }
  }
}
/** @param request - Authorized frame and west-door pose. @param options - Optional tracing.
 * @returns Actual shell geometry, not an F11 placement or route witness. */
export function buildHallShell(request: HallShellRequest, options?: HallShellOptions): HallShell {
  return new TwoStoreyHallBuilder().build(request, options);
}
