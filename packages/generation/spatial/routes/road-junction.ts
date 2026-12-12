import type { DurableId } from "@scenurgy/contracts";
import type { Point } from "./mesh";
import { verifyLevelRoad } from "./ramp";
import type { RampLayer, RampVerification } from "./ramp";

const directions = {
  east: [1, 0],
  north: [0, -1],
  south: [0, 1],
  west: [-1, 0],
} as const;
const trafficModes = new Set<string>(["in", "out", "both"]);

interface JunctionPort {
  readonly id: DurableId;
  readonly edge: keyof typeof directions;
  readonly atMm: Point;
  readonly traffic: "in" | "out" | "both";
}
interface JunctionMovement {
  readonly from: DurableId;
  readonly to: DurableId;
}
export interface JunctionDemand {
  readonly frame: DurableId;
  readonly centreMm: Point;
  readonly sideMm: number;
  readonly widthMm: number;
  readonly headroomMm: number;
  readonly ports: readonly JunctionPort[];
  readonly required: readonly JunctionMovement[];
}

export type JunctionEvidence =
  | { readonly kind: "Verified"; readonly movements: readonly JunctionMovement[] }
  | { readonly kind: "Rejected"; readonly reason: "Profile" | "Ports" | "Movement" }
  | {
      readonly kind: "Rejected";
      readonly reason: "Geometry";
      readonly physical: Extract<RampVerification, { kind: "Rejected" }>;
    };

/**
 * Certify a grade-level cardinal turning/forking pad from its real indexed surfaces.
 * Both materializations must support the entire square with clearance, including the
 * corners that would be missed by two perpendicular centre-line strips. Port IDs
 * alone do not certify its approach arms: an enclosing graph still has to fit each
 * arm's section exactly to this pad. This proof does not promise a steering radius
 * or authorize a turn across any other height in the same horizontal projection.
 */
export function verifyRoadJunction(
  pad: RampLayer,
  obstacles: readonly RampLayer[],
  demand: JunctionDemand,
  signal?: AbortSignal,
): JunctionEvidence {
  signal?.throwIfAborted();
  const {
    centreMm: [x, y, z],
    sideMm,
    widthMm,
    ports,
    required,
  } = demand;
  if (
    !Number.isSafeInteger(sideMm) ||
    !Number.isSafeInteger(widthMm) ||
    sideMm > 16000 ||
    widthMm <= 0 ||
    widthMm >= sideMm
  )
    return { kind: "Rejected", reason: "Profile" };
  if (ports.length < 2 || ports.length > 4) return { kind: "Rejected", reason: "Ports" };
  if (!required.length || required.length > ports.length * (ports.length - 1))
    return { kind: "Rejected", reason: "Movement" };
  const half = sideMm / 2;
  const byId = new Map<DurableId, JunctionPort>();
  const used = new Set<JunctionPort["edge"]>();
  for (const port of ports) {
    const {
      id,
      edge,
      atMm: [px, py, pz],
      traffic,
    } = port;
    if (
      !id ||
      byId.has(id) ||
      used.has(edge) ||
      !Object.hasOwn(directions, edge) ||
      !trafficModes.has(traffic)
    )
      return { kind: "Rejected", reason: "Ports" };
    const [dx, dz] = directions[edge];
    if (px !== x + dx * half || py !== y || pz !== z + dz * half)
      return { kind: "Rejected", reason: "Ports" };
    byId.set(id, port);
    used.add(edge);
  }
  const movements = new Map<DurableId, Set<DurableId>>();
  for (const { from, to } of required) {
    const a = byId.get(from),
      b = byId.get(to);
    const destinations = movements.get(from) ?? new Set<DurableId>();
    if (!a || !b || a === b || a.traffic === "out" || b.traffic === "in" || destinations.has(to))
      return { kind: "Rejected", reason: "Movement" };
    destinations.add(to);
    movements.set(from, destinations);
  }
  const physical = verifyLevelRoad(
    pad,
    obstacles,
    {
      frame: demand.frame,
      fromMm: [x - half, y, z],
      toMm: [x + half, y, z],
      widthMm: sideMm,
      headroomMm: demand.headroomMm,
    },
    signal,
  );
  return physical.kind === "Verified"
    ? { kind: "Verified", movements: required.map(({ from, to }) => ({ from, to })) }
    : { kind: "Rejected", reason: "Geometry", physical };
}
