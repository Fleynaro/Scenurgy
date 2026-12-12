import type { DurableId } from "@scenurgy/contracts";
import type { Point } from "@scenurgy/generation/routes/mesh";
import { verifyDirectedRoadNetwork } from "@scenurgy/generation/routes/road-network";
import type {
  RoadNetworkDemand,
  RoadNetworkEvidence,
} from "@scenurgy/generation/routes/road-network";
import { searchPlacements } from "@scenurgy/spatial-solver";
import { buildPlanarRoadDeck } from "./planar-deck";

interface Candidate {
  readonly atMm: Point;
  /** Lower is preferred. Equal scores always use frame-local coordinate order. */
  readonly cost: number;
}

interface PointDomain {
  readonly id: DurableId;
  /** A fixed director position is a singleton. A survey supplies alternatives for free stations. */
  readonly candidates: readonly Candidate[];
}

type MeasuredJunction = NonNullable<RoadNetworkDemand["junctions"]>[number];
type JunctionDemand = MeasuredJunction["demand"];
type Lane = Omit<RoadNetworkDemand["links"][number], "mesh">;
interface JunctionDomain extends PointDomain {
  readonly sideMm: number;
  readonly ports: readonly Omit<JunctionDemand["ports"][number], "atMm">[];
  readonly movements: JunctionDemand["required"];
}
export interface RoadProposalRequest
  extends Omit<RoadNetworkDemand, "stops" | "junctions" | "links"> {
  readonly stations: readonly PointDomain[];
  readonly junctions: readonly JunctionDomain[];
  readonly lanes: readonly Lane[];
  readonly thicknessMm: number;
  readonly limit: number;
}
export interface RoadProposal {
  readonly network: RoadNetworkDemand;
  readonly evidence: Extract<RoadNetworkEvidence, { kind: "Verified" }>;
}
export type RoadChoice =
  | { readonly kind: "Rejected"; readonly reason: "Profile" | "Topology" }
  | {
      readonly kind: "Unknown";
      readonly reason: "SearchExhausted" | "BudgetExceeded";
      readonly attempts: number;
      readonly backtracks: number;
    }
  | {
      readonly kind: "Proposed";
      readonly value: RoadProposal;
      readonly attempts: number;
      readonly backtracks: number;
    };

const deltas = {
  north: [0, -1],
  west: [-1, 0],
  east: [1, 0],
  south: [0, 1],
} as const;

const keyOrder = ({ id: a }: PointDomain, { id: b }: PointDomain) => (a < b ? -1 : a > b ? 1 : 0);
const costOrder = (a: Candidate, b: Candidate) =>
  a.cost - b.cost || a.atMm[0] - b.atMm[0] || a.atMm[1] - b.atMm[1] || a.atMm[2] - b.atMm[2];
const onLattice = (x: number) => Number.isSafeInteger(x) && Math.abs(x) <= 64000 && x % 125 === 0;

function portPositions(junction: JunctionDomain, at: Point): JunctionDemand["ports"] {
  const [x, y, z] = at;
  const half = junction.sideMm / 2;
  return junction.ports.map((port) => {
    const [dx, dz] = deltas[port.edge];
    return { ...port, atMm: [x + half * dx, y, z + half * dz] };
  });
}

/**
 * Search a surveyed local road graph. The survey owns build admissibility (e.g. existing
 * land, excluded volumes and structural bearings) and checks detached candidate geometry.
 * The planner never grants placement, treats a failed search as impossible, or changes a pin.
 */
export function proposeRoadNetwork(
  r: RoadProposalRequest,
  admitsSurvey: (candidate: Readonly<RoadNetworkDemand>) => boolean,
  signal?: AbortSignal,
): RoadChoice {
  signal?.throwIfAborted();
  if (
    !r.frame ||
    !onLattice(r.thicknessMm) ||
    r.thicknessMm <= 0 ||
    r.thicknessMm > 4000 ||
    !onLattice(r.widthMm / 2) ||
    r.widthMm <= 0 ||
    r.widthMm > 16000 ||
    !Number.isSafeInteger(r.limit) ||
    r.limit <= 0 ||
    r.limit > 4096 ||
    !Number.isSafeInteger(r.gradePermille) ||
    r.gradePermille < 1 ||
    r.gradePermille > 1000 ||
    !Number.isSafeInteger(r.headroomMm * 2) ||
    r.headroomMm <= 0 ||
    r.headroomMm > 64000
  )
    return { kind: "Rejected", reason: "Profile" };
  if (
    r.junctions.length > 4 ||
    r.lanes.length > 12 ||
    r.stations.length > 24 ||
    r.required.length + (r.forbidden?.length ?? 0) > 32
  )
    return { kind: "Unknown", reason: "BudgetExceeded", attempts: 0, backtracks: 0 };
  const variables = [...r.stations, ...r.junctions];
  const junctions = new Map(r.junctions.map((j) => [j.id, j]));
  const domains = new Set(variables.map((v) => v.id));
  const stops = new Set(r.stations.map((s) => s.id));
  if (
    variables.some((v) => !v.id) ||
    domains.size !== variables.length ||
    !r.lanes.length ||
    (!r.required.length && !r.forbidden?.length)
  )
    return { kind: "Rejected", reason: "Topology" };
  for (const j of r.junctions) {
    if (!onLattice(j.sideMm / 2) || j.sideMm <= r.widthMm || j.sideMm > 16000)
      return { kind: "Rejected", reason: "Profile" };
    if (j.ports.length < 2 || j.ports.length > 4) return { kind: "Rejected", reason: "Topology" };
    const edges = new Set<string>();
    for (const port of j.ports) {
      if (
        !port.id ||
        domains.has(port.id) ||
        stops.has(port.id) ||
        !Object.hasOwn(deltas, port.edge) ||
        edges.has(port.edge)
      )
        return { kind: "Rejected", reason: "Topology" };
      stops.add(port.id);
      edges.add(port.edge);
    }
  }
  if (stops.size > 24 || variables.some((v) => v.candidates.length > 64))
    return { kind: "Unknown", reason: "BudgetExceeded", attempts: 0, backtracks: 0 };
  const links = new Set(junctions.keys());
  for (const { id, from, to } of r.lanes) {
    if (!id || links.has(id) || !stops.has(from) || !stops.has(to) || from === to)
      return { kind: "Rejected", reason: "Topology" };
    links.add(id);
  }
  if (
    r.required.some(({ from, to }) => !stops.has(from) || !stops.has(to) || from === to) ||
    r.forbidden?.some(({ from, to }) => !stops.has(from) || !stops.has(to) || from === to)
  )
    return { kind: "Rejected", reason: "Topology" };
  if (
    variables.some((v) =>
      v.candidates.some(
        (p) => !Number.isSafeInteger(p.cost) || p.cost < 0 || !p.atMm.every(onLattice),
      ),
    )
  )
    return { kind: "Rejected", reason: "Profile" };

  // Cache only finite inputs, never native buffers or proof across candidate worlds. Fast
  // constraints use resolved endpoint positions; expensive physical verification runs at a leaf.
  const ordered = [...variables].sort(
    (a, b) => a.candidates.length - b.candidates.length || keyOrder(a, b),
  );
  const centres = new Map<DurableId, Point>();
  const locations = new Map<DurableId, Point>();
  const withinFrame = (a: Point, b: Point, width: number) => {
    const across = a[0] !== b[0] ? 2 : 0,
      radius = width / 2;
    return [
      a[across] - radius,
      a[across] + radius,
      b[across] - radius,
      b[across] + radius,
      a[1] - r.thicknessMm,
      b[1] - r.thicknessMm,
    ].every(onLattice);
  };
  const fitsLanes = () =>
    r.lanes.every(({ from, to, mode }) => {
      const a = locations.get(from),
        b = locations.get(to);
      if (!a || !b) return true;
      const dx = Math.abs(a[0] - b[0]),
        dz = Math.abs(a[2] - b[2]),
        rise = Math.abs(a[1] - b[1]);
      return (
        !!dx !== !!dz &&
        dx + dz <= 100000 &&
        withinFrame(a, b, r.widthMm) &&
        (mode === "level" ? rise === 0 : rise > 0 && rise * 1000 <= (dx + dz) * r.gradePermille)
      );
    });

  const result = searchPlacements<PointDomain, Candidate, RoadProposal>({
    count: ordered.length,
    limit: r.limit,
    ...(signal ? { signal } : {}),
    select: (depth) => ordered[depth],
    candidates: (v) => [...v.candidates].sort(costOrder),
    reserve(variable, { atMm }) {
      const junction = junctions.get(variable.id);
      const ports = junction ? portPositions(junction, atMm) : [{ id: variable.id, atMm }];
      if (ports.some((port) => !port.atMm.every(onLattice))) return undefined;
      if (junction) centres.set(variable.id, atMm);
      for (const port of ports) locations.set(port.id, port.atMm);
      const undo = () => {
        if (junction) centres.delete(variable.id);
        for (const port of ports) locations.delete(port.id);
      };
      if (fitsLanes()) return undo;
      undo();
      return undefined;
    },
    finish() {
      const { frame, widthMm, headroomMm, gradePermille, thicknessMm } = r;
      const stock = (fromMm: Point, toMm: Point, width: number) =>
        buildPlanarRoadDeck({ frame, fromMm, toMm, widthMm: width, thicknessMm });
      const roads: RoadNetworkDemand["links"] = r.lanes.map((lane) => {
        const a = locations.get(lane.from),
          b = locations.get(lane.to);
        if (!a || !b) throw Error("Missing resolved road ports");
        return { ...lane, mesh: stock(a, b, widthMm) };
      });
      const pads: MeasuredJunction[] = [];
      for (const j of r.junctions) {
        const centreMm = centres.get(j.id);
        if (!centreMm) throw Error("Missing resolved junction centre");
        const [x, y, z] = centreMm;
        const half = j.sideMm / 2;
        const a: Point = [x - half, y, z],
          b: Point = [x + half, y, z];
        if (![...a, ...b].every(onLattice) || !withinFrame(a, b, j.sideMm)) return undefined;
        pads.push({
          id: j.id,
          mesh: stock(a, b, j.sideMm),
          demand: {
            centreMm,
            sideMm: j.sideMm,
            ports: portPositions(j, centreMm),
            required: j.movements,
          },
        });
      }
      const network: RoadNetworkDemand = {
        frame,
        widthMm,
        headroomMm,
        gradePermille,
        required: r.required,
        ...(r.forbidden?.length ? { forbidden: r.forbidden } : {}),
        stops: Array.from(locations, ([id, atMm]) => ({ id, atMm })),
        links: roads,
        junctions: pads,
      };
      if (!admitsSurvey(network)) return undefined;
      const evidence = verifyDirectedRoadNetwork(network, signal);
      return evidence.kind === "Verified" ? { network, evidence } : undefined;
    },
  });
  return result;
}
