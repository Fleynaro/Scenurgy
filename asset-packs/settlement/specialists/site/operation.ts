import {
  executeSpecialists,
  type GenerationUnresolved,
  type SpecialistReply,
  type SpecialistTask,
} from "@scenurgy/generation";
import type { SiteRequest, SiteResult } from "../../site/model";
import type { SiteObservation } from "../../site/occupied";
import { populateDistricts } from "../../site/regions/binding";
import { solveSite } from "../../site/solve";
import type { SiteInstallation } from "./installation";

type Assignment = Extract<SiteResult, { kind: "Witness" }>;

/** @param result - Detached evidence or the actual specialist refusal, including its detail.
 * @returns Only a verified local assignment can satisfy another task's read. */
function report(result: SiteResult): SpecialistReply<Assignment> {
  return result.kind === "Witness" ? { kind: "Produced", value: result } : result;
}

/** @param result - A refusal from this closed projection, not an untrusted worker packet.
 * @returns Whether the site specialist supplied this refusal rather than the scheduler. */
function siteRefusal(
  result: GenerationUnresolved,
): result is Extract<SiteResult, { kind: "Unresolved" }> {
  return (
    result.reason !== "Stale" &&
    result.reason !== "GenesisDenied" &&
    "detail" in result &&
    typeof result.detail === "string"
  );
}

/**
 * Execute one placement attempt, either inside an already admitted compute job
 * or directly for a headless host. Both tasks are synchronous CPU operations:
 * neither leases another worker, opens a journal nor supplies publication rights.
 * @param kit - Trusted installation in this realm. Its grants never come from a task.
 * @param request - Immutable, branch-local survey after semantic projection.
 * @param signal - Lifetime of this job. The coordinator still fences its World revision.
 * @param observation - Fixed local occupancy, never permission to alter signed land.
 * @returns The complete assignment and its unchanged spatial work charge, or the
 * original classified refusal. A local witness alone is never the final answer.
 */
export async function executeSiteOperation(
  kit: SiteInstallation,
  request: SiteRequest,
  signal: AbortSignal,
  observation?: SiteObservation,
): Promise<SiteResult> {
  const local: SpecialistTask<Assignment> = {
    key: "site:survey",
    reads: [],
    run: ({ signal }) =>
      report(solveSite(request, { signal, stock: kit.stock, ...(observation && { observation }) })),
  };
  const signed: SpecialistTask<Assignment> = {
    key: "site:continuation",
    reads: [local.key],
    run({ inputs, signal }) {
      const survey = inputs.get(local.key);
      if (!survey) throw Error("Missing declared site survey");
      // The installation can require an extension even without frontage paint.
      // Let the pack enforce its own admission policy, including the no-op case.
      return report(populateDistricts(request, survey, kit, { signal, retained: !!observation }));
    },
  };
  // Exactly one dependency. These structural caps are independent of the
  // existing domain budgets, which already include discarded search branches.
  const result = await executeSpecialists([local, signed], {
    signal,
    current: () => !signal.aborted,
    parallelism: 1,
    maxRuns: 2,
    maxReplans: 0,
    limits: { maxJobs: 2, maxReads: 1, maxKeyUnits: 32 },
  });
  if (result.kind === "Unresolved") {
    if (siteRefusal(result)) return result;
    // A malformed host declaration is an implementation fault, not evidence
    // against this placement. Cancellation propagates directly from the executor.
    throw Error("Invalid site specialist projection: " + result.reason);
  }
  const assignment = result.values.get(signed.key);
  if (!assignment) throw Error("Missing declared site continuation");
  return assignment;
}
