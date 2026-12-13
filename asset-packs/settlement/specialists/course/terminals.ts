import { freezeData } from "@scenurgy/contracts";
import { SpatialBudget } from "@scenurgy/spatial-solver";
import type { SitePlan, SiteRequest } from "../../site/model";
import { AssessmentGap } from "../../site/assessment";
import { verifyTerminalCandidate } from "../../site/verify";
import { ensure, ProjectionFault, type ProjectionBudget } from "../site/survey";
import { itinerary } from "./route";
import { facingTerminal, type TerminalDomain } from "./terminal-domain";

/** @param request - Admitted, original masks; the reduced search mask is never proof.
 * @returns Reservation for one detached candidate, not a runtime estimate.
 * A leg marks each station at most once and inspects four neighbours; two orders
 * of two legs therefore cost at most 16×area. Allow another 48 full-grid passes
 * for access, grade and component checks; 16 per channel/deck for independent
 * bank and bearing observations. Larger explicit masks cannot hide in a constant.
 * The measured candidate charges stock faces and negotiated assessments separately. */
function allowance(request: SiteRequest) {
  const area = request.size ** 2;
  const ids = request.items.length,
    links = request.links.length;
  // Count the two inspections of crossing masks (full verifier and itinerary).
  const masks =
    request.samples.length +
    request.items.reduce((n, item) => n + (item.allowedCells?.length ?? 0), 0) +
    2 * (request.crossings?.reduce((n, deck) => n + deck.allowedCells.length, 0) ?? 0) +
    2 * (request.features?.reduce((n, feature) => n + (feature.allowedCells?.length ?? 0), 0) ?? 0);
  const scopes = request.rivers + (request.crossings?.length ?? 0);
  const units = (64 + 16 * scopes) * area + Math.max(32 * area, masks) + 8 * (ids ** 2 + links);
  return { masks, units };
}

/** @param input - A fresh, verified proposal plus its exact constructive and authored domains.
 * @param remaining - One allowance across rejected plans, provider choices and stale deliveries.
 * @param signal - The current writer attempt. @param accept - Recheck independent branch constraints.
 * @param report - Read-only work ledger, including disallowed placements and cancellations.
 * @returns Only a new detached placement proposal, never a physical or publication grant.
 *
 * The ordinary search ranks projections before it knows which dry *sequence*
 * must be followed. A doorway can join the middle of a mandatory section and
 * leave no simple approach. Try only zero-length approach legs at existing
 * adjacent road stations. No retry for a wrong crossing, unsupported contract,
 * lost pin or missing native result. A passing first answer stays bit-for-bit intact. */
export function recoverCourseTerminals(
  input: TerminalDomain,
  remaining: ProjectionBudget | undefined,
  signal: AbortSignal,
  accept: (alternative: SitePlan) => boolean,
  report: (counters: Readonly<Record<string, number>>) => void,
) {
  const {
    proposed,
    request,
    stock,
    road: { goal, slice },
  } = input;
  if (
    !remaining ||
    proposed.size > 32 ||
    request.frontages?.length ||
    proposed.districts ||
    proposed.feeders ||
    proposed.blockStreets ||
    proposed.avenue
  )
    return;
  const start = facingTerminal(input, goal.from, slice[0]),
    end = facingTerminal(input, goal.to, slice.at(-1));
  if (!start && !end) return;
  try {
    itinerary(goal, slice, request, proposed);
    return;
  } catch (e) {
    if (!(e instanceof ProjectionFault) || e.reason !== "SearchExhausted") throw e;
  }
  // Each endpoint has at most one different facing to its exact target.
  // The set of changed roles uniquely determines the full proposal. Trying
  // both first, then each single change, cannot duplicate a verified layout.
  const alternatives = start && end ? [[start, end], [start], [end]] : [[start ?? end]];
  const { masks, units } = allowance(request);
  const before = Math.max(0, remaining.remaining);
  const budget = new SpatialBudget(before, signal);
  let trials = 0;
  try {
    for (const turns of alternatives) {
      budget.spend(units);
      trials++;
      const candidate = freezeData({
        ...proposed,
        placed: proposed.placed.map((p) => turns.find((turn) => turn?.id === p.id) ?? p),
      });
      const verified = verifyTerminalCandidate(request, candidate, stock, budget);
      signal.throwIfAborted();
      if (!verified || !accept(candidate)) continue;
      // Audit actual neighbour visits against the up-front reservation.
      // These are INCLUDED, never another charge on the delivery account.
      let probes = masks;
      try {
        itinerary(goal, slice, request, candidate, {
          spend(count) {
            probes += count;
            ensure(probes <= units, "BudgetExceeded");
          },
        });
      } catch (e) {
        if (
          e instanceof ProjectionFault &&
          (e.reason === "SearchExhausted" || e.reason === "RejectedAssignment")
        )
          continue;
        throw e;
      }
      return {
        candidate,
        detail: {
          terminalTrials: trials,
          terminalReservation: units,
          terminalMaskAndLegProbes: probes,
          terminalWork: budget.used,
        },
      };
    }
    throw new ProjectionFault("SearchExhausted");
  } catch (e) {
    signal.throwIfAborted();
    if (e === budget.exhausted) {
      remaining.remaining = 0;
      throw new ProjectionFault("BudgetExceeded");
    }
    if (e instanceof AssessmentGap) throw new ProjectionFault(e.reason);
    throw e;
  } finally {
    remaining.remaining = Math.max(0, remaining.remaining - budget.used);
    report({
      terminalTrials: trials,
      terminalWork: budget.used,
      terminalInitial: before,
      terminalRemaining: remaining.remaining,
    });
  }
}
