import type { RoadNetworkDemand } from "@scenurgy/generation/routes/road-network";
import { proposeGroundedDistrictRoads } from "./grounded-district";
import type {
  GroundedDistrictChoice,
  GroundedDistrictRequest,
  GroundedDistrictSurvey,
} from "./grounded-district";
import { verifyDistrictTerminals } from "./terminal-joins";
import type { RetainedRoadTerminal, TerminalEvidence, TerminalTrip } from "./terminal-joins";

export interface JoinedDistrictRequest extends GroundedDistrictRequest {
  readonly trips: readonly TerminalTrip[];
}
export interface JoinedDistrictSurvey extends GroundedDistrictSurvey {
  readonly snapshot: string;
  readonly terminals: (network: RoadNetworkDemand) => readonly RetainedRoadTerminal[];
}
type Found = Extract<GroundedDistrictChoice, { kind: "Proposed" }>;
type TerminalProof = Extract<TerminalEvidence, { kind: "Verified" }>;
export type JoinedDistrictChoice =
  | Exclude<GroundedDistrictChoice, { kind: "Proposed" }>
  | (Found & { readonly terminalEvidence: TerminalProof });

/**
 * Combine current terminal, direct-ground/structural and route evidence on the
 * same exact candidate. A cheap detached corridor does not win and then fail
 * at publication: the search may choose an admissible alternative instead.
 * This function is a detached proposal; the host owns grants and replay.
 */
export function proposeJoinedRoadDistrict(
  { trips, ...request }: JoinedDistrictRequest,
  survey: JoinedDistrictSurvey,
  signal?: AbortSignal,
): JoinedDistrictChoice {
  signal?.throwIfAborted();
  if (!survey.snapshot || !trips.length)
    return { kind: "Rejected", reason: "Topology", topologies: 0 };
  if (trips.length > 16)
    return { kind: "Unknown", reason: "BudgetExceeded", topologies: 0, attempts: 0, backtracks: 0 };
  const measured = new WeakMap<RoadNetworkDemand, TerminalProof>();
  const budget: { exceeded: boolean } = { exceeded: false };
  const answer = proposeGroundedDistrictRoads(
    request,
    {
      ...survey,
      admits(network) {
        if (!survey.admits(network)) return false;
        const proof = verifyDistrictTerminals(
          network,
          survey.snapshot,
          survey.terminals(network),
          trips,
          signal,
        );
        if (proof.kind !== "Verified") {
          if (
            proof.reason === "BudgetExceeded" ||
            (proof.reason === "Measured" && proof.evidence.reason === "BudgetExceeded")
          )
            budget.exceeded = true;
          return false;
        }
        measured.set(network, proof);
        return true;
      },
    },
    signal,
  );
  if (answer.kind !== "Proposed")
    return answer.kind === "Unknown" && budget.exceeded
      ? { ...answer, reason: "BudgetExceeded" }
      : answer;
  const terminalEvidence = measured.get(answer.value.network);
  if (!terminalEvidence) throw Error("Missing retained terminal evidence");
  return { ...answer, terminalEvidence };
}
