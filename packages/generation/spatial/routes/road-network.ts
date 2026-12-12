import type { DurableId } from "@scenurgy/contracts";
import { meshLimits } from "./mesh";
import type { Point, RouteMesh } from "./mesh";
import { verifyLevelRoad, verifyPlanarRoadRamp } from "./ramp";
import type { RampLayer, RampVerification } from "./ramp";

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
export interface RoadNetworkDemand {
  readonly frame: DurableId;
  readonly stops: readonly RoadStop[];
  readonly links: readonly RoadLink[];
  readonly required: readonly { readonly from: DurableId; readonly to: DurableId }[];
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
      readonly reason: "BudgetExceeded" | "Graph" | "NeedsJunction" | "Disconnected" | "Geometry";
      readonly link?: DurableId;
      readonly physical?: Extract<RampVerification, { kind: "Rejected" }>;
    };
type Bounds = readonly [x0: number, z0: number, x1: number, z1: number];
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
 * proximity or intersecting XZ geometry, joins pieces. This first edition admits only straight
 * shared landings: a turn or a fork needs separately proved junction geometry, so it is refused.
 * The caller supplies installed owners covering this region and owns any durable transaction.
 * @returns Stable link IDs proving each required direction or a scoped refusal.
 */
export function verifyDirectedRoadNetwork(
  demand: RoadNetworkDemand,
  signal?: AbortSignal,
): RoadNetworkEvidence {
  signal?.throwIfAborted();
  if (demand.links.length > 12 || demand.stops.length > 24 || demand.required.length > 32)
    return { kind: "Rejected", reason: "BudgetExceeded" };
  const stops = new Map(demand.stops.map((s) => [s.id, s.atMm]));
  if (
    !demand.frame ||
    !demand.links.length ||
    !demand.required.length ||
    stops.size !== demand.stops.length ||
    new Set(demand.links.map((p) => p.id)).size !== demand.links.length ||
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
  for (const group of incidents.values()) {
    const [a, b] = group;
    if (group.length > 2 || (a && b && !hasStraightJoin(a, b)))
      return { kind: "Rejected", reason: "NeedsJunction" };
  }
  const adjacency = new Map<DurableId, { to: DurableId; link: DurableId }[]>();
  for (const { link, a, b } of pieces) {
    signal?.throwIfAborted();
    const radius = demand.widthMm / 2;
    const corridor: Bounds = [
      Math.min(a[0], b[0]) - radius,
      Math.min(a[2], b[2]) - radius,
      Math.max(a[0], b[0]) + radius,
      Math.max(a[2], b[2]) + radius,
    ];
    const neighbors = pieces
      .filter((p) => p.link !== link && overlaps(p.bounds, corridor))
      .map((p) => p.link.mesh);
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
    for (const [from, to] of directions) {
      const edges = adjacency.get(from) ?? [];
      edges.push({ to, link: link.id });
      adjacency.set(from, edges);
    }
  }
  const paths: DurableId[][] = [];
  for (const { from, to } of demand.required) {
    signal?.throwIfAborted();
    if (from === to || !stops.has(from) || !stops.has(to))
      return { kind: "Rejected", reason: "Graph" };
    const queue = [from];
    const seen = new Map<DurableId, { prev: DurableId; link: DurableId } | undefined>([
      [from, undefined],
    ]);
    for (const id of queue) {
      if (id === to) break;
      for (const edge of adjacency.get(id) ?? []) {
        if (seen.has(edge.to)) continue;
        seen.set(edge.to, { prev: id, link: edge.link });
        queue.push(edge.to);
      }
    }
    if (!seen.has(to)) return { kind: "Rejected", reason: "Disconnected" };
    const path: DurableId[] = [];
    let step = seen.get(to);
    while (step) {
      path.push(step.link);
      step = seen.get(step.prev);
    }
    paths.push(path.reverse());
  }
  return { kind: "Verified", paths };
}
