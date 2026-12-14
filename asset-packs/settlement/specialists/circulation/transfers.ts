import type { DurableId, Vec3 } from "@scenurgy/contracts";
import { verifyHallRoute, verifyInteriorAscent } from "./storey-route";
import { upperDeparture } from "./upper-walk";
import type { PartReadback } from "./parts";

interface Link {
  readonly from: DurableId;
  readonly to: DurableId;
  readonly relation: string;
}

/** A structural dependency, not a layout template. It is needed only when
 * somebody actually consumes an upper outlet. No incoming exterior, end
 * destination type or number of other roles is mandated. */
interface ActiveExit {
  readonly shell: DurableId;
  readonly stair: DurableId;
  readonly arrival?: DurableId;
  readonly target: DurableId;
}

/** Transient measurements regenerated after both cold load and publication
 * checks. The journal keeps original relations and recipes, never this cache. */
export interface LevelTransfer extends ActiveExit {
  readonly frame: DurableId;
  readonly thresholdMm: Vec3;
  readonly landingMm: Vec3;
  readonly turnMm: Vec3;
  readonly departureMm: Vec3;
  readonly rises: number;
  readonly clearWidthMm: number;
  readonly headroomMm: number;
}

/** @param owners - Every component with an upper outlet in the granted frame.
 * @param edges - Prior and proposed edges expressed in durable identities.
 * @returns Dependencies for the used outlets. Do not confuse the external
 * level neighbour with the distinct well owner. Replaying a previously
 * observed edge must neither spend another port nor change the owner. */
export function activeExits(owners: ReadonlySet<DurableId>, edges: readonly Link[]) {
  const result: ActiveExit[] = [];
  for (const owner of owners) {
    const outgoing = edges.find((e) => e.from === owner && e.relation === "circulation:continues");
    if (!outgoing) continue;
    const stair = edges.find((e) => e.to === owner && e.relation === "circulation:ascentIn");
    if (!stair) return;
    const entry = edges.find((e) => e.to === owner && e.relation === "circulation:continues");
    result.push({
      shell: owner,
      stair: stair.from,
      target: outgoing.to,
      ...(entry && { arrival: entry.from }),
    });
  }
  return result;
}

/** @param active - Resolved once on the bounded relation graph.
 * @param parts - The actual live/proposed contributors, not unbound providers.
 * @param signal - Cooperative cancellation.
 * @returns Measured inter-level routes. Each pairwise seam is checked
 * separately by measuredJoin; here the transition must traverse its own
 * shell through the same flight. Include the full exterior apron whenever
 * it was acquired; a nominal rise on a missing or capped stair is not enough. */
export function measureLevelTransfers(
  active: readonly ActiveExit[],
  parts: ReadonlyMap<DurableId, PartReadback>,
  signal: AbortSignal,
) {
  const result: LevelTransfer[] = [];
  for (const link of active) {
    signal.throwIfAborted();
    const shell = parts.get(link.shell),
      stair = parts.get(link.stair)?.mesh,
      arrival = link.arrival && parts.get(link.arrival)?.mesh,
      target = parts.get(link.target)?.mesh;
    if (!shell?.pose || !shell.mesh || !stair || !target || (link.arrival && !arrival)) return;
    const route = { anchor: shell.pose, shell: shell.mesh, stair };
    const path = arrival
      ? verifyHallRoute({ ...route, exterior: arrival }, signal)
      : verifyInteriorAscent(route, signal);
    if (path.kind !== "Verified") return;
    const across = upperDeparture(shell, [stair, target, ...(arrival ? [arrival] : [])], signal);
    if (!across) return;
    const { westMm, floorMm, centerZmm } = shell.pose;
    result.push({
      ...link,
      frame: shell.frame,
      thresholdMm: [westMm, floorMm, centerZmm],
      landingMm: across.landing,
      turnMm: across.turn,
      departureMm: across.mouth.at,
      rises: path.rises,
      clearWidthMm: path.clearWidthM * 1000,
      headroomMm: path.headroomM * 1000,
    });
  }
  return result;
}
