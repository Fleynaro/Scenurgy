import { emitPrismBuffers, prismCounts } from "../geometry/prism-mesh";
import { checkCrossingAnchor, crossingDeckProfile, crossingDeckVersion } from "./profile";
import type { CrossingDeck, CrossingDeckOptions, CrossingDeckRequest } from "./profile";

/** Counts are known before allocation because the installed edition, not a client request, owns the recipe. */
export const crossingCounts = prismCounts(crossingDeckProfile.solids);
/** @param request - Exact, frame-bound position of the west end; positive X goes to the east end.
 * @param options - Optional host observation. Collector/start/end failure never changes the result.
 * @returns Fresh frame-metre buffers for display and static contact. No survey, World mutation, or
 * native resource is created here. A translated placement gets no access to a previous caller's arrays. */
export function buildCrossingDeck(
  request: CrossingDeckRequest,
  options: CrossingDeckOptions = {},
): CrossingDeck {
  let observed: ReturnType<NonNullable<CrossingDeckOptions["observe"]>> | undefined,
    complete = false;
  try {
    observed = options.observe?.("settlement.crossing_deck.build");
  } catch {
    /* offline exporter */
  }
  try {
    checkCrossingAnchor(request);
    const output = emitPrismBuffers(
      request,
      crossingDeckProfile.solids,
      crossingCounts,
      "crossing-deck",
    );
    complete = true;
    return { frame: request.frame, version: crossingDeckVersion, ...output };
  } finally {
    try {
      observed?.finish(complete ? "ok" : "error", complete ? "Built" : "InvalidDeck", {
        "scenurgy.crossing_deck.parts": complete ? crossingDeckProfile.solids.length : 0,
        "scenurgy.crossing_deck.triangles": complete ? crossingCounts.indices / 3 : 0,
      });
    } catch {
      /* geometry never depends on the diagnostic sink */
    }
  }
}
