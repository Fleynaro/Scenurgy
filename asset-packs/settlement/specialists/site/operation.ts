import type { SignedPlanTrace } from "../../site/regions/decision-trace";
import type { SiteRequest, SiteResult } from "../../site/model";
import type { SiteObservation } from "../../site/occupied";
import { populateDistricts } from "../../site/regions/binding";
import { needsTributary } from "../../site/regions/tributary-grant";
import { mayOpenRoadBoundary } from "../../site/roads";
import { solveSite } from "../../site/solve";
import type { SiteInstallation } from "./installation";
import { SpatialBudget } from "@scenurgy/spatial-solver";
import { denseProofWork } from "../../site/regions/dense-proof";
import {
  denseReadOnly,
  installedDenseAuthor,
  installedUrbanPairs,
} from "../../site/regions/connection-identity";

type Assignment = Extract<SiteResult, { kind: "Witness" }>;
type Refusal = Extract<SiteResult, { kind: "Unresolved" }>;

// Each signed invocation has its own bounded street, parcel and extension probes.
// Cap their total separately from the local placement quota, including rejected calls.
const maxContinuationChecks = 4;

/**
 * Execute the coupled survey and signed continuation inside a single compute job,
 * or directly in a headless recipient. A failed continuation can reopen local
 * pose and terrain choices while retaining the original requirements and grants.
 * @param kit - Trusted installation in this realm.
 * @param request - Immutable, branch-local survey after semantic projection.
 * @param signal - Job lifetime. The coordinator separately fences its World revision.
 * @param observation - Protected local occupancy and terrain, including exclusions.
 * @param decisions - Optional sampled diagnostics, owned by this compute attempt.
 * @returns A complete checked candidate, or a classified refusal without a local prefix.
 */
export async function executeSiteOperation(
  kit: SiteInstallation,
  request: SiteRequest,
  signal: AbortSignal,
  observation?: SiteObservation,
  decisions?: SignedPlanTrace,
): Promise<SiteResult> {
  // Keep the async delivery boundary even though both specialists run on the
  // same compute slot. An already retired job never begins local work.
  await Promise.resolve();
  signal.throwIfAborted();
  if (denseReadOnly(kit)) {
    decisions?.record("scope_denied");
    return {
      kind: "Unresolved",
      reason: "Unsupported",
      detail: "Signed page edition is read-only",
    };
  }

  const dense =
    installedDenseAuthor(kit, kit.metadata.lock) ||
    (installedUrbanPairs(kit, kit.metadata.lock) && request.frontages?.some((z) => z.subdivide))
      ? new SpatialBudget(denseProofWork)
      : undefined;
  let attempts = 0;
  let rejectedDetail: string | undefined;
  let canChangeFrontage: boolean | undefined;
  let terminal: Refusal | undefined;
  let extension: Assignment | undefined;
  const stop = Error("Signed continuation stopped");

  try {
    const local = solveSite(request, {
      signal,
      stock: kit.stock,
      ...(observation && { observation }),
      acceptCandidate(plan) {
        signal.throwIfAborted();
        if (attempts >= maxContinuationChecks) {
          decisions?.record("work_limit");
          terminal = {
            kind: "Unresolved",
            reason: "BudgetExceeded",
            detail: "Joint survey and continuation allowance exhausted",
          };
          throw stop;
        }
        attempts++;
        // The continuation reports additional work relative to this candidate.
        // The local work counter is finalized only after negotiation completes.
        const result = populateDistricts(request, { kind: "Witness", plan, work: 0 }, kit, {
          signal,
          retained: !!observation,
          ...(decisions && { decisions }),
          ...(dense && { dense }),
        });
        if (result.kind === "Witness") {
          extension = result.plan === plan ? undefined : result;
          return true;
        }
        if (result.reason === "RejectedAssignment" || result.reason === "SearchExhausted") {
          if (request.frontages && !needsTributary(kit.stock)) {
            canChangeFrontage ??= mayOpenRoadBoundary(request, kit, observation?.plan);
            if (!canChangeFrontage) {
              // A different local pose or terrain variant cannot open this hard
              // boundary. Preserve the measured refusal instead of spending the
              // rest of the allowance on equivalent candidates.
              terminal = result;
              throw stop;
            }
          }
          rejectedDetail = result.detail;
          decisions?.record("surface_reopened");
          return false;
        }
        // Missing authority or exhausted dependent work cannot be repaired by
        // changing a local pose within this attempt.
        terminal = result;
        throw stop;
      },
    });
    signal.throwIfAborted();
    if (local.kind === "Unresolved")
      return local.reason === "SearchExhausted" && rejectedDetail !== undefined
        ? { ...local, detail: rejectedDetail }
        : local;
    return extension
      ? {
          kind: "Witness",
          plan: structuredClone(extension.plan),
          work: local.work + extension.work,
        }
      : local;
  } catch (error) {
    if (error === stop && terminal) return terminal;
    throw error;
  }
}
