import type { DurableId } from "@scenurgy/contracts";
import { meshLimits } from "./mesh";
import type { Point, RouteMesh } from "./mesh";
import { verifyLevelRoad, verifyPlanarRoadRamp } from "./ramp";
import type { RampLayer, RampVerification } from "./ramp";
import { intersectingClaims, linearClaim } from "./road-claims";
import type { RoadBounds, RoadClaim } from "./road-claims";
import { verifyRoadJunction } from "./road-junction";
import type { JunctionDemand, JunctionEvidence } from "./road-junction";

interface RoadStop {
  readonly id: DurableId;
  readonly atMm: Point;
}
interface RoadLink {
  readonly id: DurableId;
  readonly from: DurableId;
  readonly to: DurableId;
  readonly mode: "level" | "ramp";
  readonly traffic: "forward" | "both";
  readonly mesh: RampLayer;
}
interface RoadJunction {
  readonly id: DurableId;
  readonly demand: Omit<JunctionDemand, "frame" | "widthMm" | "headroomMm">;
  readonly mesh: RampLayer;
}
interface RoadTrip {
  readonly from: DurableId;
  readonly to: DurableId;
}
export interface RoadNetworkDemand {
  readonly frame: DurableId;
  readonly stops: readonly RoadStop[];
  readonly links: readonly RoadLink[];
  readonly junctions?: readonly RoadJunction[];
  readonly required: readonly RoadTrip[];
  /** Directed pairs that must remain disconnected in this complete bounded road graph.
   * An omitted constraint does not prohibit a trip or claim anything about off-frame roads. */
  readonly forbidden?: readonly RoadTrip[];
  readonly widthMm: number;
  readonly headroomMm: number;
  readonly gradePermille: number;
}
export type RoadNetworkEvidence =
  | {
      readonly kind: "Verified";
      readonly paths: readonly (readonly DurableId[])[];
    }
  | {
      readonly kind: "Rejected";
      readonly reason:
        | "BudgetExceeded"
        | "Graph"
        | "NeedsJunction"
        | "Disconnected"
        | "ForbiddenPath"
        | "Geometry"
        | "Overlap";
      readonly link?: DurableId;
      readonly trip?: RoadTrip;
      readonly physical?: Extract<RampVerification, { kind: "Rejected" }>;
      readonly junction?: Extract<JunctionEvidence, { kind: "Rejected" }>;
    };
type Bounds = RoadBounds;
interface LinkStation {
  readonly position: Point;
  readonly toward: Point;
}

/** Broad phase only. Untrusted/rejected buffers cannot be silently omitted from clearance. */
function extent(mesh: RouteMesh, before: Bounds): Bounds | undefined {
  const values = mesh.positions;
  if (
    !(values instanceof Float32Array) ||
    values.length === 0 ||
    values.length % 3 ||
    values.length > 3 * meshLimits.vertices
  )
    return;
  let [x0, z0, x1, z1] = before;
  for (let i = 0; i < values.length; i += 3) {
    const x = values[i],
      y = values[i + 1],
      z = values[i + 2];
    if (x === undefined || z === undefined || ![x, y, z].every(Number.isFinite)) return;
    x0 = Math.min(x0, x * 1000);
    z0 = Math.min(z0, z * 1000);
    x1 = Math.max(x1, x * 1000);
    z1 = Math.max(z1, z * 1000);
  }
  return [x0, z0, x1, z1];
}

const linkMode = (kind: unknown, traffic: unknown) =>
  (kind === "level" || kind === "ramp") && (traffic === "forward" || traffic === "both");

function overlaps(a: Bounds, b: Bounds) {
  return a[0] <= b[2] && a[2] >= b[0] && a[1] <= b[3] && a[3] >= b[1];
}

function hasOutwardArm(port: JunctionDemand["ports"][number], station: LinkStation) {
  const [x, y, z] = port.atMm;
  const [sx, sy, sz] = station.position;
  if (x !== sx || y !== sy || z !== sz) return false;
  const [tx, , tz] = station.toward;
  switch (port.edge) {
    case "east":
      return tz === z && tx > x;
    case "west":
      return tz === z && tx < x;
    case "north":
      return tx === x && tz < z;
    case "south":
      return tx === x && tz > z;
  }
}

function hasStraightJoin(a: LinkStation, b: LinkStation) {
  const [x, , z] = a.position;
  const [ax, , az] = a.toward;
  const [bx, , bz] = b.toward;
  return (
    (az === z && bz === z && (ax - x) * (bx - x) < 0) ||
    (ax === x && bx === x && (az - z) * (bz - z) < 0)
  );
}

/**
 * Verify a bounded directed through-network from actual stock. Declared stop identity, not
 * proximity or intersecting XZ geometry, joins pieces. A turn or fork at a shared landing
 * needs an explicit pad and separately fitted exterior ports. The caller supplies all
 * relevant installed owners in this frame and owns any durable transaction. A forbidden
 * trip is checked on the same graph as required trips, not on a geometry approximation.
 * @param demand - Candidate stock, exact traffic permissions and scoped trip constraints.
 * @param signal - Cancellation of the enclosing proof.
 * @returns Stable physical owner IDs proving each required direction or a scoped refusal.
 */
export function verifyDirectedRoadNetwork(
  demand: RoadNetworkDemand,
  signal?: AbortSignal,
): RoadNetworkEvidence {
  signal?.throwIfAborted();
  const junctions = demand.junctions ?? [];
  const forbidden = demand.forbidden ?? [];
  if (
    demand.links.length > 12 ||
    junctions.length > 4 ||
    demand.stops.length > 24 ||
    demand.required.length + forbidden.length > 32
  )
    return { kind: "Rejected", reason: "BudgetExceeded" };
  const stops = new Map(demand.stops.map((s) => [s.id, s.atMm]));
  if (
    !demand.frame ||
    !demand.links.length ||
    (!demand.required.length && !forbidden.length) ||
    stops.size !== demand.stops.length ||
    demand.required.some(({ from, to }) => from === to || !stops.has(from) || !stops.has(to)) ||
    forbidden.some(({ from, to }) => from === to || !stops.has(from) || !stops.has(to)) ||
    new Set([...demand.links, ...junctions].map((p) => p.id)).size !==
      demand.links.length + junctions.length ||
    demand.stops.some(
      (s) =>
        !s.id || !s.atMm.every((n) => Number.isSafeInteger(n * 2) && Math.abs(n) <= 65_536_000),
    )
  )
    return { kind: "Rejected", reason: "Graph" };
  const incidents = new Map<DurableId, LinkStation[]>();
  const pieces: { link: RoadLink; a: Point; b: Point; bounds: Bounds }[] = [];
  for (const link of demand.links) {
    signal?.throwIfAborted();
    const a = stops.get(link.from),
      b = stops.get(link.to);
    if (
      !a ||
      !b ||
      !link.id ||
      a === b ||
      link.from === link.to ||
      link.mesh.frame !== demand.frame ||
      !linkMode(link.mode, link.traffic)
    )
      return { kind: "Rejected", reason: "Graph", link: link.id };
    const visible = extent(link.mesh.geometry, [Infinity, Infinity, -Infinity, -Infinity]);
    const bounds = visible && extent(link.mesh.collision, visible);
    if (!bounds) return { kind: "Rejected", reason: "Geometry", link: link.id };
    pieces.push({ link, a, b, bounds });
    for (const [id, position, toward] of [
      [link.from, a, b],
      [link.to, b, a],
    ] as const) {
      const entries = incidents.get(id) ?? [];
      entries.push({ position, toward });
      incidents.set(id, entries);
    }
  }
  const pads: { junction: RoadJunction; bounds: Bounds }[] = [];
  const portIds = new Set<DurableId>();
  for (const junction of junctions) {
    signal?.throwIfAborted();
    if (!junction.id || junction.mesh.frame !== demand.frame)
      return { kind: "Rejected", reason: "Graph", link: junction.id };
    if (junction.demand.ports.length > 4) return { kind: "Rejected", reason: "BudgetExceeded" };
    for (const port of junction.demand.ports) {
      const [arm, overlap] = incidents.get(port.id) ?? [];
      if (portIds.has(port.id) || !arm || overlap || !hasOutwardArm(port, arm))
        return { kind: "Rejected", reason: "Graph", link: junction.id };
      portIds.add(port.id);
    }
    const visible = extent(junction.mesh.geometry, [Infinity, Infinity, -Infinity, -Infinity]);
    const bounds = visible && extent(junction.mesh.collision, visible);
    if (!bounds) return { kind: "Rejected", reason: "Geometry", link: junction.id };
    pads.push({ junction, bounds });
  }
  for (const group of incidents.values()) {
    const [a, b] = group;
    if (group.length > 2 || (a && b && !hasStraightJoin(a, b)))
      return { kind: "Rejected", reason: "NeedsJunction" };
  }
  const claims: RoadClaim[] = [];
  for (const { link, a, b } of pieces) {
    const claim = linearClaim(link.id, a, b, demand.widthMm);
    if (claim) claims.push(claim);
  }
  for (const { junction } of pads) {
    const {
      centreMm: [x, y, z],
      sideMm,
    } = junction.demand;
    const half = sideMm / 2;
    const claim = linearClaim(junction.id, [x - half, y, z], [x + half, y, z], sideMm);
    if (claim) claims.push(claim);
  }
  const overlap = intersectingClaims(claims);
  if (overlap) return { kind: "Rejected", reason: "Overlap", link: overlap };

  const adjacency = new Map<DurableId, { to: DurableId; link: DurableId }[]>();
  const connect = (from: DurableId, to: DurableId, link: DurableId) => {
    const edges = adjacency.get(from) ?? [];
    edges.push({ to, link });
    adjacency.set(from, edges);
  };
  for (const { junction, bounds } of pads) {
    const neighbors = [
      ...pieces.filter((piece) => overlaps(bounds, piece.bounds)).map(({ link }) => link.mesh),
      ...pads
        .filter((other) => other.junction !== junction && overlaps(bounds, other.bounds))
        .map((other) => other.junction.mesh),
    ];
    const proof = verifyRoadJunction(
      junction.mesh,
      neighbors,
      {
        ...junction.demand,
        frame: demand.frame,
        widthMm: demand.widthMm,
        headroomMm: demand.headroomMm,
      },
      signal,
    );
    if (proof.kind !== "Verified")
      return { kind: "Rejected", reason: "Geometry", link: junction.id, junction: proof };
    for (const { from, to } of proof.movements) connect(from, to, junction.id);
  }
  for (const { link, a, b } of pieces) {
    signal?.throwIfAborted();
    const radius = demand.widthMm / 2;
    const corridor: Bounds = [
      Math.min(a[0], b[0]) - radius,
      Math.min(a[2], b[2]) - radius,
      Math.max(a[0], b[0]) + radius,
      Math.max(a[2], b[2]) + radius,
    ];
    const neighbors = [
      ...pieces
        .filter((p) => p.link !== link && overlaps(p.bounds, corridor))
        .map((p) => p.link.mesh),
      ...pads.filter((p) => overlaps(p.bounds, corridor)).map((p) => p.junction.mesh),
    ];
    const section = {
      frame: demand.frame,
      fromMm: a,
      toMm: b,
      widthMm: demand.widthMm,
      headroomMm: demand.headroomMm,
    };
    const proof =
      link.mode === "ramp"
        ? verifyPlanarRoadRamp(
            link.mesh,
            neighbors,
            { ...section, gradePermille: demand.gradePermille },
            signal,
          )
        : verifyLevelRoad(link.mesh, neighbors, section, signal);
    if (proof.kind !== "Verified")
      return { kind: "Rejected", reason: "Geometry", link: link.id, physical: proof };
    const directions =
      link.traffic === "both"
        ? ([
            [link.from, link.to],
            [link.to, link.from],
          ] as const)
        : ([[link.from, link.to]] as const);
    for (const [from, to] of directions) connect(from, to, link.id);
  }
  // Equal-length proofs must survive reordering of independent installation inputs.
  for (const edges of adjacency.values())
    edges.sort((a, b) => (a.link < b.link ? -1 : a.link > b.link ? 1 : 0));
  type Step = { readonly prev: DurableId; readonly link: DurableId };
  const searches = new Map<DurableId, ReadonlyMap<DurableId, Step | undefined>>();
  /** @param from - Validated start. @returns Shortest physical witnesses to each reachable stop. */
  function fromStop(from: DurableId): ReadonlyMap<DurableId, Step | undefined> {
    signal?.throwIfAborted();
    const existing = searches.get(from);
    if (existing) return existing;
    const queue = [from];
    const reached = new Map<DurableId, Step | undefined>([[from, undefined]]);
    // Use one bounded directed search per source. A negative query must exhaust
    // the graph; stopping at the end of an unrelated positive path proves nothing.
    for (const id of queue) {
      for (const edge of adjacency.get(id) ?? []) {
        if (reached.has(edge.to)) continue;
        reached.set(edge.to, { prev: id, link: edge.link });
        queue.push(edge.to);
      }
    }
    searches.set(from, reached);
    return reached;
  }
  const paths: DurableId[][] = [];
  for (const { from, to } of demand.required) {
    const seen = fromStop(from);
    if (!seen.has(to)) return { kind: "Rejected", reason: "Disconnected" };
    const path: DurableId[] = [];
    let step = seen.get(to);
    while (step) {
      path.push(step.link);
      step = seen.get(step.prev);
    }
    paths.push(path.reverse());
  }
  for (const trip of forbidden)
    if (fromStop(trip.from).has(trip.to))
      return { kind: "Rejected", reason: "ForbiddenPath", trip: { from: trip.from, to: trip.to } };
  return { kind: "Verified", paths };
}
