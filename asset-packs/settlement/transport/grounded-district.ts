import type { DurableId, Vec3 } from "@scenurgy/contracts";
import type { RoadNetworkDemand } from "@scenurgy/generation/routes/road-network";
import type { RoadBearingSurvey } from "./bearing";
import { proposeDistrictRoads } from "./district-proposal";
import type { DistrictRoadChoice, DistrictRoadRequest } from "./district-proposal";
import { verifyRoadBed } from "./road-bed";
import type { RoadBedEvidence } from "./road-bed";

type Lane = RoadNetworkDemand["links"][number];
type Junction = NonNullable<RoadNetworkDemand["junctions"]>[number];
type RoadSurface = { readonly id: DurableId; readonly mesh: Lane["mesh"] };
type Bed = RoadBearingSurvey["foundation"];
type BedProof = Extract<RoadBedEvidence, { kind: "Verified" }>;
type Found = Extract<DistrictRoadChoice, { kind: "Proposed" }>;

export interface GroundedDistrictRequest extends DistrictRoadRequest {
  /** A fixed lane-to-land assignment is an authored requirement, not a preference. */
  readonly bedPins?: readonly { readonly lane: DurableId; readonly bed: DurableId }[];
  /** A junction may name its own authorized direct bed; neighboring lanes cannot supply it. */
  readonly junctionBedPins?: readonly { readonly junction: DurableId; readonly bed: DurableId }[];
}
type DistrictSurvey = Parameters<typeof proposeDistrictRoads>[1];
export interface GroundedDistrictSurvey extends DistrictSurvey {
  /** Only current, registered, already scoped land sources. This port does not mint grants. */
  readonly beds: (lane: Lane, geometry: RoadNetworkDemand) => readonly Bed[];
  /** Independently registered complete direct bedding for each turning pad. An omitted
   * supplier cannot authorize a suspended junction. */
  readonly junctionBeds?: (junction: Junction, geometry: RoadNetworkDemand) => readonly Bed[];
}
export type GroundedDistrictChoice =
  | Exclude<DistrictRoadChoice, { kind: "Proposed" }>
  | (Found & { readonly beds: readonly BedProof[]; readonly junctionBeds: readonly BedProof[] });

const byId = (a: Bed, b: Bed) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0);
const bedsPerSurface = 8;

/**
 * Host-facing option: every chosen lane has one exact direct bed or the structural strip's
 * independent set of verified bearings. Every turning pad has a separately measured
 * direct bed across its complete footprint or an independently required bearing chain,
 * not merely support at the attached limbs. Mesh ownership/land rights,
 * terminal joints and publication remain host duties.
 */
export function proposeGroundedDistrictRoads(
  request: GroundedDistrictRequest,
  survey: GroundedDistrictSurvey,
  signal?: AbortSignal,
): GroundedDistrictChoice {
  signal?.throwIfAborted();
  const { bedPins = [], junctionBedPins = [], ...district } = request;
  if (bedPins.length > 12 || junctionBedPins.length > 4)
    return { kind: "Unknown", reason: "BudgetExceeded", attempts: 0, backtracks: 0, topologies: 0 };
  const declared = new Map(district.corridors.map((c) => [c.lane.id, c]));
  const pinned = new Map<DurableId, DurableId>();
  for (const { lane, bed } of bedPins) {
    const corridor = declared.get(lane);
    if (!bed || !corridor || corridor.grounding || pinned.has(lane))
      return { kind: "Rejected", reason: "Topology", topologies: 0 };
    pinned.set(lane, bed);
  }
  const junctions = new Set(district.junctions.map(({ id }) => id));
  const suspended = new Set(district.junctionGrounding?.map(({ junction }) => junction));
  const pinnedJunctions = new Map<DurableId, DurableId>();
  for (const { junction, bed } of junctionBedPins) {
    if (
      !bed ||
      !junctions.has(junction) ||
      suspended.has(junction) ||
      pinnedJunctions.has(junction)
    )
      return { kind: "Rejected", reason: "Topology", topologies: 0 };
    pinnedJunctions.set(junction, bed);
  }
  const evidence = new WeakMap<
    RoadNetworkDemand,
    { readonly beds: readonly BedProof[]; readonly junctionBeds: readonly BedProof[] }
  >();
  const budget: { exceeded: boolean } = { exceeded: false };
  const findBed = (
    surface: RoadSurface,
    fromMm: Vec3,
    toMm: Vec3,
    widthMm: number,
    foundation: readonly Bed[],
    pin: DurableId | undefined,
  ): BedProof | undefined => {
    if (foundation.length > bedsPerSurface) {
      budget.exceeded = true;
      return undefined;
    }
    const candidates = foundation.filter((bed) => !pin || bed.id === pin).sort(byId);
    if (new Set(candidates.map((b) => b.id)).size !== candidates.length) return undefined;
    const road = { ...surface.mesh, id: surface.id };
    for (const bed of candidates) {
      const proof = verifyRoadBed(
        {
          frame: district.frame,
          road: road.id,
          bed: bed.id,
          fromMm,
          toMm,
          widthMm,
          thicknessMm: district.thicknessMm,
        },
        road,
        bed,
        signal,
      );
      if (proof.kind === "Verified") return proof;
      if (proof.reason === "BudgetExceeded") budget.exceeded = true;
    }
    return undefined;
  };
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
          const fit = findBed(
            lane,
            fromMm,
            toMm,
            network.widthMm,
            survey.beds(lane, network),
            pinned.get(lane.id),
          );
          if (!fit) return false;
          beds.push(fit);
        }
        const junctionBeds: BedProof[] = [];
        for (const pad of network.junctions ?? []) {
          signal?.throwIfAborted();
          if (suspended.has(pad.id)) continue;
          const {
            centreMm: [x, y, z],
            sideMm,
          } = pad.demand;
          const half = sideMm / 2;
          // The actual generated square owns its full underside. Adjacent lane widths
          // or the smaller turning path cannot stand in for corners of the pad.
          const fit = findBed(
            pad,
            [x - half, y, z],
            [x + half, y, z],
            sideMm,
            survey.junctionBeds?.(pad, network) ?? [],
            pinnedJunctions.get(pad.id),
          );
          if (!fit) return false;
          junctionBeds.push(fit);
        }
        evidence.set(network, { beds, junctionBeds });
        return true;
      },
    },
    signal,
  );
  if (result.kind !== "Proposed")
    return result.kind === "Unknown" && budget.exceeded
      ? { ...result, reason: "BudgetExceeded" }
      : result;
  const measured = evidence.get(result.value.network);
  if (
    !measured ||
    measured.beds.length + result.supports.length !== result.value.network.links.length ||
    measured.junctionBeds.length + result.junctionSupports.length !==
      (result.value.network.junctions?.length ?? 0)
  )
    throw Error("Missing retained physical support for a district surface");
  return { ...result, ...measured };
}
