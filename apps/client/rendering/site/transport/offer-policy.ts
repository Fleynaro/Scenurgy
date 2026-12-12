import { ContractFault, type DurableId, type Vec3 } from "@scenurgy/contracts";
import type { BearingCandidate } from "@scenurgy/settlement-pack/transport/bearing-chain";
import type { BearingOfferIdentity } from "@scenurgy/settlement-pack/transport/bearing-offers";
import type { BearingPositions } from "@scenurgy/settlement-pack/transport/bearing-positions";
import type {
  GroundedDistrictRequest,
  GroundedDistrictSurvey,
} from "@scenurgy/settlement-pack/transport/grounded-district";
import { measureRoadSourceOffers, roadSourceLeaseCurrent, type RoadSource } from "./source";

/** Host-declared width/seat search under a single compatible deck. Opting in
 * replaces only this lane's supplier of candidates, not its rights, a direct
 * bed, the traffic volume, or the independent deck measurement. */
export interface LaneOfferPolicy
  extends Pick<BearingPositions, "widthMm" | "lengthMm" | "windows" | "cap"> {
  readonly lane: DurableId;
  /** Each ordinal must already be authorized by this command's finite write fence. */
  identify(ordinal: number): BearingOfferIdentity | undefined;
}

/** Bounded composition for exact host installations. Do not turn unknown
 * budget or stale authority into an empty, physically disproved inventory. */
export function withMeasuredLaneOffers(
  source: RoadSource,
  demand: GroundedDistrictRequest,
  base: GroundedDistrictSurvey,
  policies: readonly LaneOfferPolicy[],
  signal?: AbortSignal,
): GroundedDistrictSurvey | undefined {
  const supported = new Set(demand.corridors.filter((c) => c.grounding).map(({ lane }) => lane.id));
  if (
    !roadSourceLeaseCurrent(source) ||
    source.frame !== demand.frame ||
    policies.length > 12 ||
    new Set(policies.map(({ lane }) => lane)).size !== policies.length ||
    policies.some((p) => !supported.has(p.lane) || p.widthMm > demand.widthMm)
  )
    return undefined;
  const owners = new Map(policies.map((policy) => [policy.lane, policy]));
  // Scoped to one source lease only. The exact same placement can be proposed
  // by more than one topology. A second identical query is not a new crop.
  const seen = new Map<LaneOfferPolicy, Map<string, readonly BearingCandidate[]>>();
  let cachedPlacements = 0;
  const underside = ([x, y, z]: Vec3): Vec3 => [x, y - demand.thicknessMm, z];
  return {
    ...base,
    candidates(lane, network) {
      signal?.throwIfAborted();
      if (!roadSourceLeaseCurrent(source)) return [];
      const policy = owners.get(lane.id);
      if (!policy) return base.candidates(lane, network);
      if (network.frame !== source.frame || network.widthMm !== demand.widthMm) return [];
      const from = network.stops.find(({ id }) => id === lane.from)?.atMm;
      const to = network.stops.find(({ id }) => id === lane.to)?.atMm;
      if (!from || !to) return [];
      const start = underside(from),
        end = underside(to);
      const key = [...start, ...end].join(",");
      const rows = seen.get(policy) ?? new Map<string, readonly BearingCandidate[]>();
      const prior = rows.get(key);
      if (prior) return prior;
      if (cachedPlacements >= 64)
        throw new ContractFault("BudgetExceeded", "", "Road footing placement budget exhausted");
      const { cap, lengthMm, widthMm, windows } = policy;
      const result = measureRoadSourceOffers(
        source,
        {
          deckId: lane.id,
          frame: source.frame,
          foundationId: source.landId,
          start,
          end,
          widthMm,
          windows,
          cap,
          ...(lengthMm !== undefined && { lengthMm }),
        },
        (ordinal) => policy.identify(ordinal),
        signal,
      );
      if (result.kind === "BudgetExceeded")
        throw new ContractFault("BudgetExceeded", "", "Road footing survey budget exhausted");
      if (result.kind !== "Measured") return [];
      cachedPlacements++;
      rows.set(key, result.candidates);
      seen.set(policy, rows);
      return result.candidates;
    },
  };
}
