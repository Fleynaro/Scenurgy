import type { DurableId } from "@scenurgy/contracts";
import type { RoadProposalRequest } from "./proposal";
import { proposeSupportedRoadNetwork } from "./supported-proposal";
import type { JunctionGrounding, SupportedRoadChoice } from "./supported-proposal";

type Lane = RoadProposalRequest["lanes"][number];
type Movement = RoadProposalRequest["required"][number];
type Survey = Parameters<typeof proposeSupportedRoadNetwork>[2];
type Grounding = Parameters<typeof proposeSupportedRoadNetwork>[1][number];

interface Corridor {
  /** An authored route is required. The survey may offer legal edges at unspecified locations,
   * but cannot quietly demote an authored lane to an option. */
  readonly lane: Lane;
  readonly required: boolean;
  readonly cost: number;
  readonly grounding?: Omit<Grounding, "lane">;
}

export interface DistrictRoadRequest extends Omit<RoadProposalRequest, "lanes" | "limit"> {
  // All declared stations, junctions, movements and ports remain required; only corridors
  // explicitly marked optional are delegated. This cannot drop a difficult authored turn.
  readonly corridors: readonly Corridor[];
  /** The selected turning pad must use its own measured structural supports. */
  readonly junctionGrounding?: readonly JunctionGrounding[];
  /** Total placement attempts across all tried topologies, not a limit per topology. */
  readonly placementLimit: number;
  /** Total visits to a connectivity-compatible graph, irrespective of its geometry. */
  readonly topologyLimit: number;
}

export type DistrictRoadChoice = SupportedRoadChoice & { readonly topologies: number };

const order = (a: DurableId, b: DurableId) => (a < b ? -1 : a > b ? 1 : 0);
const optionalLimit = 8;
const laneLimit = 12;

function reachable(
  lanes: readonly Lane[],
  movements: readonly Movement[],
  needs: readonly Movement[],
) {
  const next = new Map<DurableId, DurableId[]>();
  const add = (from: DurableId, to: DurableId) => {
    const links = next.get(from);
    if (links) links.push(to);
    else next.set(from, [to]);
  };
  for (const { from, to } of movements) add(from, to);
  for (const { from, to, traffic } of lanes) {
    add(from, to);
    if (traffic === "both") add(to, from);
  }
  const reached = new Map<DurableId, ReadonlySet<DurableId>>();
  for (const { from, to } of needs) {
    if (from === to) return false;
    if (!reached.has(from)) {
      const seen = new Set([from]);
      // Set iteration visits new insertions: BFS with no separate queue and no linear shift.
      for (const at of seen) for (const neighbor of next.get(at) ?? []) seen.add(neighbor);
      reached.set(from, seen);
    }
    if (!reached.get(from)?.has(to)) return false;
  }
  return true;
}

/**
 * Choose a directed local district topology from surveyed corridor opportunities before
 * searching exact geometry. Different candidates can fail foundation or clearance checks:
 * only a leaf with actual render and collision stock evidence for that same leaf can win. Exhaustion is not proof
 * that an arbitrary wider region is impossible. This module never changes World authority.
 */
export function proposeDistrictRoads(
  request: DistrictRoadRequest,
  survey: Survey,
  signal?: AbortSignal,
): DistrictRoadChoice {
  signal?.throwIfAborted();
  const { corridors, junctionGrounding = [], topologyLimit, placementLimit, ...profile } = request;
  const rejected = (reason: "Topology" | "Profile") =>
    ({ kind: "Rejected", reason, topologies: 0 }) as const;
  let attempts = 0,
    backtracks = 0,
    topologies = 0;
  const unknown = (reason: "BudgetExceeded" | "SearchExhausted") =>
    ({ kind: "Unknown", reason, attempts, backtracks, topologies }) as const;
  if (
    !Number.isSafeInteger(placementLimit) ||
    placementLimit < 1 ||
    placementLimit > 4096 ||
    !Number.isSafeInteger(topologyLimit) ||
    topologyLimit < 1 ||
    topologyLimit > 256
  )
    return rejected("Profile");
  if (
    corridors.length > laneLimit + optionalLimit ||
    profile.junctions.length > 4 ||
    junctionGrounding.length > 4 ||
    profile.stations.length > 24 ||
    profile.required.length > 32
  )
    return unknown("BudgetExceeded");
  const allStops = [
    ...profile.stations.map(({ id }) => id),
    ...profile.junctions.flatMap(({ ports }) => ports.map(({ id }) => id)),
  ];
  const stops = new Set(allStops);
  const ids = new Set(profile.junctions.map(({ id }) => id));
  if (
    stops.size !== allStops.length ||
    ids.size !== profile.junctions.length ||
    allStops.some((id) => !id || ids.has(id))
  )
    return rejected("Topology");
  if (
    new Set(junctionGrounding.map(({ junction }) => junction)).size !== junctionGrounding.length ||
    junctionGrounding.some(({ junction }) => !ids.has(junction))
  )
    return rejected("Topology");
  if (
    junctionGrounding.some(
      ({ minCount, maxGapMm, axis }) =>
        (axis !== undefined && !["x", "z"].includes(axis)) ||
        !Number.isSafeInteger(minCount) ||
        minCount < 1 ||
        minCount > 64 ||
        !Number.isSafeInteger(maxGapMm) ||
        maxGapMm < 1,
    )
  )
    return rejected("Profile");
  if (
    !profile.required.length ||
    profile.required.some(({ from, to }) => !stops.has(from) || !stops.has(to) || from === to)
  )
    return rejected("Topology");
  for (const { lane, cost, grounding } of corridors) {
    const { id, from, to, mode, traffic } = lane;
    if (
      !id ||
      ids.has(id) ||
      from === to ||
      !stops.has(from) ||
      !stops.has(to) ||
      !["level", "ramp"].includes(mode) ||
      !["forward", "both"].includes(traffic)
    )
      return rejected("Topology");
    if (
      !Number.isSafeInteger(cost) ||
      cost < 0 ||
      cost > 1_000_000 ||
      (grounding !== undefined &&
        (!Number.isSafeInteger(grounding.minCount) ||
          grounding.minCount < 1 ||
          grounding.minCount > 64 ||
          !Number.isSafeInteger(grounding.maxGapMm) ||
          grounding.maxGapMm < 1))
    )
      return rejected("Profile");
    ids.add(id);
  }
  const ordered = [...corridors].sort((a, b) => order(a.lane.id, b.lane.id));
  const mandatory = ordered.filter(({ required }) => required);
  const optional = ordered.filter(({ required }) => !required);
  if (optional.length > optionalLimit || mandatory.length > laneLimit)
    return unknown("BudgetExceeded");

  // It is cheaper to reject a wrong traffic direction here than to materialize a whole
  // mesh and try foundations. Junction movements remain promises until physically checked.
  const movements = profile.junctions.flatMap(({ movements }) => movements);
  if (
    !reachable(
      ordered.map(({ lane }) => lane),
      movements,
      profile.required,
    )
  )
    return rejected("Topology");

  const masks = Array.from({ length: 1 << optional.length }, (_, mask) => {
    let cost = 0,
      count = 0;
    for (const [index, item] of optional.entries())
      if (mask & (1 << index)) {
        count++;
        cost += item.cost;
      }
    return { mask, cost, count };
  }).sort((a, b) => a.cost - b.cost || a.count - b.count || a.mask - b.mask);

  let limited = false;
  for (const { mask, count } of masks) {
    signal?.throwIfAborted();
    if (mandatory.length + count > laneLimit) {
      limited = true;
      continue;
    }
    const selected = [...mandatory, ...optional.filter((_, i) => mask & (1 << i))].sort((a, b) =>
      order(a.lane.id, b.lane.id),
    );
    if (!selected.length) continue;
    const lanes = selected.map(({ lane }) => lane);
    const incidents = new Map<DurableId, number>();
    for (const { from, to } of lanes) {
      incidents.set(from, (incidents.get(from) ?? 0) + 1);
      incidents.set(to, (incidents.get(to) ?? 0) + 1);
    }
    // The exact downstream stock verifier requires one real arm per declared junction port.
    if (
      profile.junctions.some(({ ports }) => ports.some(({ id }) => incidents.get(id) !== 1)) ||
      !reachable(lanes, movements, profile.required)
    )
      continue;
    if (topologies === topologyLimit || attempts >= placementLimit)
      return unknown("BudgetExceeded");
    topologies++;
    const answer = proposeSupportedRoadNetwork(
      {
        ...profile,
        lanes,
        limit: placementLimit - attempts,
      },
      selected.flatMap(({ lane, grounding }) =>
        grounding ? [{ lane: lane.id, ...grounding }] : [],
      ),
      survey,
      signal,
      junctionGrounding,
    );
    // Rejected denotes a malformed declaration, not an unsupported candidate. Do not
    // reinterpret bad authored input as an invitation to choose a permissive branch.
    if (answer.kind === "Rejected") return { ...answer, topologies };
    attempts += answer.attempts;
    backtracks += answer.backtracks;
    if (answer.kind === "Proposed") return { ...answer, attempts, backtracks, topologies };
    limited ||= answer.reason === "BudgetExceeded";
  }
  return unknown(limited ? "BudgetExceeded" : "SearchExhausted");
}
