import type { DurableId, Vec3 } from "@scenurgy/contracts";
import type { RoadNetworkDemand } from "@scenurgy/generation/routes/road-network";
import type { BearingCandidate, SupportedSpanSelection } from "./bearing-chain";
import { selectSupportedSpan } from "./bearing-chain";
import type { BearingClearance, RoadBearing } from "./bearing";
import type { RoadChoice, RoadProposalRequest } from "./proposal";
import { proposeRoadNetwork } from "./proposal";

interface FootingProfile {
  readonly minCount: number;
  readonly maxGapMm: number;
}
interface GroundingDemand extends FootingProfile {
  readonly lane: DurableId;
}
export interface JunctionGrounding extends FootingProfile {
  readonly junction: DurableId;
  readonly axis?: "x" | "z";
}

type Lane = RoadNetworkDemand["links"][number];
type Junction = NonNullable<RoadNetworkDemand["junctions"]>[number];

interface GroundingSurvey {
  /** Admits the draft frame and horizontal claims against its real local snapshot. */
  readonly admits: (network: RoadNetworkDemand) => boolean;
  /** Only measured, authority-filtered foundations for this actual proposed lane. */
  readonly candidates: (lane: Lane, network: RoadNetworkDemand) => readonly BearingCandidate[];
  /** Independently measured candidates beneath the selected turning deck. */
  readonly junctionCandidates?: (
    pad: Junction,
    network: RoadNetworkDemand,
  ) => readonly BearingCandidate[];
  readonly protectedSpace?: readonly BearingClearance[];
}

type BearingProof = Extract<SupportedSpanSelection, { kind: "Verified" }>;
interface SupportedJunction {
  readonly junction: DurableId;
  readonly proof: BearingProof;
}
interface SupportedLane {
  readonly lane: DurableId;
  readonly proof: BearingProof;
}

export type SupportedRoadChoice =
  | Exclude<RoadChoice, { kind: "Proposed" }>
  | (Extract<RoadChoice, { kind: "Proposed" }> & {
      readonly supports: readonly SupportedLane[];
      readonly junctionSupports: readonly SupportedJunction[];
    });

function passage(a: Vec3, b: Vec3, spanMm: number, heightMm: number): BearingClearance {
  // Superset of the actual drivable volume. Outward integer rounding is a
  // conservative restriction on new stock, never a change to authored road geometry.
  const half = spanMm / 2;
  return {
    minMm: [
      Math.floor(Math.min(a[0], b[0]) - half),
      Math.floor(Math.min(a[1], b[1])),
      Math.floor(Math.min(a[2], b[2]) - half),
    ],
    maxMm: [
      Math.ceil(Math.max(a[0], b[0]) + half),
      Math.ceil(Math.max(a[1], b[1]) + heightMm),
      Math.ceil(Math.max(a[2], b[2]) + half),
    ],
  };
}

function bearingVolume(bearing: RoadBearing): BearingClearance {
  const low: [number, number, number] = [Infinity, Infinity, Infinity];
  const high: [number, number, number] = [-Infinity, -Infinity, -Infinity];
  const vertices = bearing.collision.positions;
  for (let i = 0; i < vertices.length; i += 3) {
    for (const axis of [0, 1, 2] as const) {
      const v = vertices[i + axis];
      if (v === undefined) throw Error("Missing registered bearing geometry");
      low[axis] = Math.min(low[axis], Math.floor(v * 1000));
      high[axis] = Math.max(high[axis], Math.ceil(v * 1000));
    }
  }
  return { minMm: low, maxMm: high };
}

/**
 * Approve the entire proposed leaf or let the ordinary bounded road solver choose
 * another authorized leaf. Actual support meshes and all required lane witnesses
 * travel with the same surviving proposal; no best-effort floating network.
 * These constraints are geometric and scoped, not a civil load or World authority.
 */
export function proposeSupportedRoadNetwork(
  request: RoadProposalRequest,
  grounding: readonly GroundingDemand[],
  survey: GroundingSurvey,
  signal?: AbortSignal,
  junctionGrounding: readonly JunctionGrounding[] = [],
): SupportedRoadChoice {
  signal?.throwIfAborted();
  if (
    grounding.length > 12 ||
    junctionGrounding.length > 4 ||
    (survey.protectedSpace?.length ?? 0) > 48
  )
    return { kind: "Unknown", reason: "BudgetExceeded", attempts: 0, backtracks: 0 };
  const laneIds = new Set(request.lanes.map((lane) => lane.id));
  const junctionIds = new Set(request.junctions.map(({ id }) => id));
  if (
    new Set(grounding.map(({ lane }) => lane)).size !== grounding.length ||
    grounding.some(({ lane }) => !laneIds.has(lane)) ||
    new Set(junctionGrounding.map(({ junction }) => junction)).size !== junctionGrounding.length ||
    junctionGrounding.some(({ junction }) => !junctionIds.has(junction))
  )
    return { kind: "Rejected", reason: "Topology" };
  if (
    junctionGrounding.some(({ axis }) => axis !== undefined && !["x", "z"].includes(axis)) ||
    [...grounding, ...junctionGrounding].some(
      ({ minCount, maxGapMm }) =>
        !Number.isSafeInteger(maxGapMm) ||
        maxGapMm <= 0 ||
        !Number.isSafeInteger(minCount) ||
        minCount < 1 ||
        minCount > 64,
    )
  )
    return { kind: "Rejected", reason: "Profile" };
  const ordered = [...grounding].sort((a, b) => (a.lane < b.lane ? -1 : 1));
  const orderedJunctions = [...junctionGrounding].sort((a, b) =>
    a.junction < b.junction ? -1 : 1,
  );
  let measured:
    | {
        network: RoadNetworkDemand;
        supports: readonly SupportedLane[];
        junctionSupports: readonly SupportedJunction[];
      }
    | undefined;
  const budget: { exceeded: boolean } = { exceeded: false };
  const solved = proposeRoadNetwork(
    request,
    (network) => {
      signal?.throwIfAborted();
      if (!survey.admits(network)) return false;
      const positions = new Map(network.stops.map(({ id, atMm }) => [id, atMm]));
      const lanes = new Map(network.links.map((lane) => [lane.id, lane]));
      const endpoints = (lane: Lane) => {
        const from = positions.get(lane.from),
          to = positions.get(lane.to);
        if (!from || !to) throw Error("Missing measured lane");
        return [from, to] as const;
      };
      const spaces = new Map(
        network.links.map((lane) => {
          const [a, b] = endpoints(lane);
          const alongX = a[0] !== b[0],
            half = network.widthMm / 2;
          const coverage = passage(a, b, network.widthMm, network.headroomMm);
          // The clearance stops at the longitudinal station planes; only the transverse
          // direction gets a lane-width extension. An adjacent registered landing is legal.
          return [
            lane.id,
            alongX
              ? {
                  ...coverage,
                  minMm: [
                    Math.floor(Math.min(a[0], b[0])),
                    coverage.minMm[1],
                    Math.floor(a[2] - half),
                  ] as Vec3,
                  maxMm: [
                    Math.ceil(Math.max(a[0], b[0])),
                    coverage.maxMm[1],
                    Math.ceil(a[2] + half),
                  ] as Vec3,
                }
              : {
                  ...coverage,
                  minMm: [
                    Math.floor(a[0] - half),
                    coverage.minMm[1],
                    Math.floor(Math.min(a[2], b[2])),
                  ] as Vec3,
                  maxMm: [
                    Math.ceil(a[0] + half),
                    coverage.maxMm[1],
                    Math.ceil(Math.max(a[2], b[2])),
                  ] as Vec3,
                },
          ] as const;
        }),
      );
      const pads = new Map((network.junctions ?? []).map((pad) => [pad.id, pad]));
      for (const [id, { demand }] of pads)
        spaces.set(
          id,
          passage(demand.centreMm, demand.centreMm, demand.sideMm, network.headroomMm),
        );
      const supports: SupportedLane[] = [];
      const junctionSupports: SupportedJunction[] = [];
      const priorBearings: BearingClearance[] = [];
      // The same load path verifier takes the measured lane or measured pad, plus the
      // exact foreign travel envelopes. A pad bears against its own underside, never
      // an adjoining lane. Bearing bodies are protected against later support choices.
      const support = (
        surface: Lane | Junction,
        fromMm: Vec3,
        toMm: Vec3,
        { minCount, maxGapMm }: FootingProfile,
        candidates: readonly BearingCandidate[],
      ): BearingProof | undefined => {
        const proof = selectSupportedSpan(
          {
            deck: { ...surface.mesh, id: surface.id },
            fromMm,
            toMm,
            minCount,
            maxGapMm,
            candidates,
            clearances: [
              ...(survey.protectedSpace ?? []),
              ...priorBearings,
              ...Array.from(spaces.entries())
                .filter(([owner]) => owner !== surface.id)
                .map(([, box]) => box),
            ],
          },
          signal,
        );
        if (proof.kind !== "Verified") {
          if (proof.reason === "BudgetExceeded") budget.exceeded = true;
          return undefined;
        }
        priorBearings.push(...proof.bearings.map(({ stock }) => bearingVolume(stock)));
        return proof;
      };
      for (const demand of ordered) {
        signal?.throwIfAborted();
        const lane = lanes.get(demand.lane);
        if (!lane) throw Error("Missing authorized supported lane");
        const [a, b] = endpoints(lane);
        const proof = support(lane, a, b, demand, survey.candidates(lane, network));
        if (!proof) return false;
        supports.push({ lane: lane.id, proof });
      }
      for (const demand of orderedJunctions) {
        signal?.throwIfAborted();
        const pad = pads.get(demand.junction);
        if (!pad) throw Error("Missing authorized supported junction");
        const {
          centreMm: [x, y, z],
          sideMm,
        } = pad.demand;
        const half = sideMm / 2;
        // The same square can be supported in either direction. An explicit
        // chain direction is a firm requirement, otherwise try each legal axis.
        const candidates = survey.junctionCandidates?.(pad, network) ?? [];
        const alongX = () => support(pad, [x - half, y, z], [x + half, y, z], demand, candidates);
        const alongZ = () => support(pad, [x, y, z - half], [x, y, z + half], demand, candidates);
        const proof =
          demand.axis === "z" ? alongZ() : (alongX() ?? (demand.axis ? undefined : alongZ()));
        if (!proof) return false;
        junctionSupports.push({ junction: pad.id, proof });
      }
      measured = { network, supports, junctionSupports };
      return true;
    },
    signal,
  );
  if (solved.kind !== "Proposed")
    return solved.kind === "Unknown" && budget.exceeded
      ? { ...solved, reason: "BudgetExceeded" }
      : solved;
  if (measured?.network !== solved.value.network) throw Error("Lost accepted bearing witness");
  return { ...solved, supports: measured.supports, junctionSupports: measured.junctionSupports };
}
