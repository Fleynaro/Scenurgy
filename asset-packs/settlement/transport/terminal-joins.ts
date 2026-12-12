import type { DurableId, Vec3 } from "@scenurgy/contracts";
import { verifyDirectedRoadNetwork } from "@scenurgy/generation/routes/road-network";
import type {
  RoadNetworkDemand,
  RoadNetworkEvidence,
} from "@scenurgy/generation/routes/road-network";

type Lane = RoadNetworkDemand["links"][number];
type Stop = RoadNetworkDemand["stops"][number];
type Rejection = Exclude<RoadNetworkEvidence, { kind: "Verified" }>;

export interface RetainedRoadTerminal {
  readonly id: DurableId;
  /** The owner and immutable source digest are read from the host's retained stock.
   * They are not evidence if supplied directly by an author or candidate worker. */
  readonly owner: DurableId;
  readonly source: string;
  readonly snapshot: string;
  readonly stop: Stop;
  readonly anchor: Stop;
  readonly edge: DurableId;
  readonly mode: Lane["mode"];
  /** Direction relative to the new connector. */
  readonly access: "enter" | "exit" | "both";
  readonly mesh: Lane["mesh"];
}

export interface TerminalTrip {
  readonly from: DurableId;
  readonly to: DurableId;
}
export type TerminalEvidence =
  | {
      readonly kind: "Verified";
      readonly trips: readonly (TerminalTrip & {
        readonly links: readonly DurableId[];
        readonly fromOwner: DurableId;
        readonly toOwner: DurableId;
        readonly fromSource: string;
        readonly toSource: string;
      })[];
    }
  | {
      readonly kind: "Rejected";
      readonly reason: "Scope" | "Terminal" | "Direction" | "Path" | "BudgetExceeded";
    }
  | { readonly kind: "Rejected"; readonly reason: "Measured"; readonly evidence: Rejection };

const equal = (a: Vec3, b: Vec3) => a[0] === b[0] && a[1] === b[1] && a[2] === b[2];

/**
 * Independently verify required trips from inside one retained lane, across the proposed
 * network and into the other retained lane. Only supplied old stubs take part, never a
 * guessed continuation through an unrelated road. An inexact mouth is not snapped.
 * The caller must authenticate the snapshot, source read/attachment rights and placement
 * grant before calling. This pure join check does not issue a World obligation.
 */
export function verifyDistrictTerminals(
  network: RoadNetworkDemand,
  expectedSnapshot: string,
  terminals: readonly RetainedRoadTerminal[],
  trips: readonly TerminalTrip[],
  signal?: AbortSignal,
): TerminalEvidence {
  signal?.throwIfAborted();
  if (!expectedSnapshot || !terminals.length || !trips.length)
    return { kind: "Rejected", reason: "Terminal" };
  if (terminals.length > 8 || trips.length > 16)
    return { kind: "Rejected", reason: "BudgetExceeded" };
  const available = new Map<DurableId, RetainedRoadTerminal>();
  const newLanes = new Set(network.links.map(({ id }) => id));
  const newStops = new Map(network.stops.map((stop) => [stop.id, stop.atMm]));
  const reserved = new Set([
    ...newLanes,
    ...newStops.keys(),
    ...(network.junctions ?? []).map(({ id }) => id),
  ]);
  const used = new Set<DurableId>();
  const stops = [...network.stops],
    links = [...network.links];
  for (const port of terminals) {
    if (
      port.snapshot !== expectedSnapshot ||
      port.mesh.frame !== network.frame ||
      !/^[0-9a-f]{64}$/i.test(port.source) ||
      !port.owner
    )
      return { kind: "Rejected", reason: "Scope" };
    const at = newStops.get(port.stop.id);
    if (
      !at ||
      !equal(at, port.stop.atMm) ||
      !port.id ||
      available.has(port.id) ||
      used.has(port.stop.id) ||
      !port.anchor.id ||
      !port.edge ||
      port.anchor.id === port.edge ||
      reserved.has(port.anchor.id) ||
      reserved.has(port.edge) ||
      !["enter", "exit", "both"].includes(port.access)
    )
      return { kind: "Rejected", reason: "Terminal" };
    available.set(port.id, port);
    reserved.add(port.anchor.id);
    reserved.add(port.edge);
    used.add(port.stop.id);
    stops.push(port.anchor);
    const [from, to] =
      port.access === "exit" ? [port.stop.id, port.anchor.id] : [port.anchor.id, port.stop.id];
    links.push({
      id: port.edge,
      from,
      to,
      mode: port.mode,
      traffic: port.access === "both" ? "both" : "forward",
      mesh: port.mesh,
    });
  }
  const required: TerminalTrip[] = [...network.required];
  const endpoints: Array<readonly [RetainedRoadTerminal, RetainedRoadTerminal]> = [];
  for (const trip of trips) {
    const from = available.get(trip.from),
      to = available.get(trip.to);
    if (!from || !to || from === to) return { kind: "Rejected", reason: "Terminal" };
    if (from.access === "exit" || to.access === "enter")
      return { kind: "Rejected", reason: "Direction" };
    required.push({ from: from.anchor.id, to: to.anchor.id });
    endpoints.push([from, to]);
  }
  const result = verifyDirectedRoadNetwork({ ...network, stops, links, required }, signal);
  if (result.kind !== "Verified") return { kind: "Rejected", reason: "Measured", evidence: result };
  const measured: Array<Extract<TerminalEvidence, { kind: "Verified" }>["trips"][number]> = [];
  for (const [i, [from, to]] of endpoints.entries()) {
    const path = result.paths[network.required.length + i];
    if (
      !path ||
      path[0] !== from.edge ||
      path.at(-1) !== to.edge ||
      !path.some((id) => newLanes.has(id))
    )
      return { kind: "Rejected", reason: "Path" };
    measured.push({
      from: from.id,
      to: to.id,
      links: path,
      fromOwner: from.owner,
      toOwner: to.owner,
      fromSource: from.source,
      toSource: to.source,
    });
  }
  return { kind: "Verified", trips: measured };
}
