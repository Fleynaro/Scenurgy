import type { DurableId } from "@scenurgy/contracts";
import type { RoadNetworkDemand } from "@scenurgy/generation/routes/road-network";
import type { RoadBearingSurvey } from "./bearing";
import { proposeDistrictRoads } from "./district-proposal";
import type { DistrictRoadChoice, DistrictRoadRequest } from "./district-proposal";
import { verifyRoadBed } from "./road-bed";
import type { RoadBedEvidence } from "./road-bed";

type Lane = RoadNetworkDemand["links"][number];
type Bed = RoadBearingSurvey["foundation"];
type BedProof = Extract<RoadBedEvidence, { kind: "Verified" }>;
type Found = Extract<DistrictRoadChoice, { kind: "Proposed" }>;

export interface GroundedDistrictRequest extends DistrictRoadRequest {
  /** A fixed lane-to-land assignment is an authored requirement, not a preference. */
  readonly bedPins?: readonly { readonly lane: DurableId; readonly bed: DurableId }[];
}
type DistrictSurvey = Parameters<typeof proposeDistrictRoads>[1];
export interface GroundedDistrictSurvey extends DistrictSurvey {
  /** Only current, registered, already scoped land sources. This port does not mint grants. */
  readonly beds: (lane: Lane, geometry: RoadNetworkDemand) => readonly Bed[];
}
export type GroundedDistrictChoice =
  | Exclude<DistrictRoadChoice, { kind: "Proposed" }>
  | (Found & { readonly beds: readonly BedProof[] });

const byId = (a: Bed, b: Bed) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0);
const bedsPerLane = 8;

/**
 * Host-facing option: every chosen lane has one exact direct bed or the structural strip's
 * independent set of verified bearings. A topology success with neither is never a usable
 * district. Mesh ownership/land rights, terminal joints and publication remain host duties.
 */
export function proposeGroundedDistrictRoads(
  request: GroundedDistrictRequest,
  survey: GroundedDistrictSurvey,
  signal?: AbortSignal,
): GroundedDistrictChoice {
  signal?.throwIfAborted();
  const { bedPins = [], ...district } = request;
  if (bedPins.length > 12)
    return { kind: "Unknown", reason: "BudgetExceeded", attempts: 0, backtracks: 0, topologies: 0 };
  const declared = new Map(district.corridors.map((c) => [c.lane.id, c]));
  const pinned = new Map<DurableId, DurableId>();
  for (const { lane, bed } of bedPins) {
    const corridor = declared.get(lane);
    if (!bed || !corridor || corridor.grounding || pinned.has(lane))
      return { kind: "Rejected", reason: "Topology", topologies: 0 };
    pinned.set(lane, bed);
  }
  const evidence = new WeakMap<RoadNetworkDemand, readonly BedProof[]>();
  const budget: { exceeded: boolean } = { exceeded: false };
  const result = proposeDistrictRoads(
    {
      ...district,
      corridors: district.corridors.map((c) =>
        pinned.has(c.lane.id) ? { ...c, required: true } : c,
      ),
    },
    {
      ...survey,
      admits(network) {
        if (!survey.admits(network)) return false;
        const stations = new Map(network.stops.map((s) => [s.id, s.atMm]));
        const beds: BedProof[] = [];
        for (const lane of network.links) {
          signal?.throwIfAborted();
          const descriptor = declared.get(lane.id);
          const fromMm = stations.get(lane.from),
            toMm = stations.get(lane.to);
          if (!descriptor || !fromMm || !toMm) return false;
          // The support-aware solver will measure the same chosen elevated deck's bearings.
          if (descriptor.grounding) continue;
          const sources = survey.beds(lane, network);
          if (sources.length > bedsPerLane) {
            budget.exceeded = true;
            return false;
          }
          const chosen = pinned.get(lane.id);
          const candidates = sources.filter((bed) => !chosen || bed.id === chosen).sort(byId);
          if (new Set(candidates.map((b) => b.id)).size !== candidates.length) return false;
          const { frame, widthMm } = network;
          let fit: BedProof | undefined;
          for (const bed of candidates) {
            const proof = verifyRoadBed(
              {
                frame,
                road: lane.id,
                bed: bed.id,
                fromMm,
                toMm,
                widthMm,
                thicknessMm: district.thicknessMm,
              },
              { ...lane.mesh, id: lane.id },
              bed,
              signal,
            );
            if (proof.kind === "Verified") {
              fit = proof;
              break;
            }
            if (proof.reason === "BudgetExceeded") budget.exceeded = true;
          }
          if (!fit) return false;
          beds.push(fit);
        }
        evidence.set(network, beds);
        return true;
      },
    },
    signal,
  );
  if (result.kind !== "Proposed")
    return result.kind === "Unknown" && budget.exceeded
      ? { ...result, reason: "BudgetExceeded" }
      : result;
  const beds = evidence.get(result.value.network);
  if (!beds || beds.length + result.supports.length !== result.value.network.links.length)
    throw Error("Missing retained physical support for a district lane");
  return { ...result, beds };
}
