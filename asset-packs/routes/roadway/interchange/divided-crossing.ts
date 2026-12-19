import type { Point } from "../../core/index";
import type { RoadLink, RoadNetwork, RoadNode } from "./plan";

/** Geometry inputs in degrees/metres. These are neither a traffic phase
 * model nor automatic permission to alter an authored city approach. */
export interface DividedCrossing {
  /** Main avenue's centre bearing, clockwise from the +Z direction. */
  readonly bearing?: number;
  /** Included angle between the avenue and the opposing collector pair. */
  readonly skew?: number;
  /** Curvature used to align the paired one-way approaches with the avenue. */
  readonly splay?: number;
  /** Basic half-length. Keep enough straight/curved route past the hub trim. */
  readonly reach?: number;
  readonly laneWidth?: number;
}

const rad = Math.PI / 180;
function measure(v: number, lo: number, hi: number, kind: string): number {
  if (!Number.isFinite(v) || v < lo || v > hi)
    throw new RangeError("Divided crossing " + kind + " out of range");
  return v;
}
/** Return a reusable editable [four approaches / six sockets] native graph.
 *
 * A divided boulevard has two actual one-way, two-lane carriageways per
 * end, not yellow paint on top of one four-lane road. Each arc departs the
 * hub at ±splay, then unwinds to run parallel to the avenue at its external
 * socket. The arc chord bisects those headings, so the endpoint bearing is
 * only half the signed turn. The gap between the separated arms is never
 * passed to the hub as another paved strip.
 *
 * A two-way collector enters at an independent angle, with walks on both
 * sides. Crossings face the junction; the generated graph does not claim a
 * refuge connection through the outside median or change the traffic AI.
 */
export function dividedCrossing(input: DividedCrossing = {}): RoadNetwork {
  const axis = measure(input.bearing ?? 0, -360, 360, "bearing");
  const skew = measure(input.skew ?? 68, 57, 80, "skew");
  const splay = measure(input.splay ?? 12, 11, 16, "splay");
  const reach = measure(input.reach ?? 72, 65, 95, "reach");
  const laneWidth = measure(input.laneWidth ?? 3.25, 3.05, 3.60, "lane width");
  const point = (distance: number, heading: number): Point =>
    [distance * Math.sin(heading * rad), 0, distance * Math.cos(heading * rad)];
  const nodes: RoadNode[] = [{ id: "centre", at: [0, 0, 0] }];
  const edges: RoadLink[] = [];
  for (const [id, direction, side, leaves, scale] of [
    ["northOut", 0, 1, true, 1],
    ["northIn", 0, -1, false, .99],
    ["southOut", 180, 1, true, 1.043],
    ["southIn", 180, -1, false, 1.05],
  ] as const) {
    const turn = side * splay;
    nodes.push({ id, at: point(reach * scale, axis + direction + turn * .5) });
    edges.push({
      id, from: leaves ? "centre" : id, to: leaves ? id : "centre",
      oneWay: true,
      bend: leaves ? -turn : turn,
      // Both edges of an avenue end have an outside walk. There's no raised
      // walk between the opposing strips in the planned central reserve.
      // No zebra on either branch until a real median refuge serves both.
      section: { lanes: 2, laneWidth, shoulder: .25, walkLeft: 0, walkRight: 1.85 },
    });
  }
  for (const [id, heading, scale] of [
    ["eastCollector", skew, .78], ["westCollector", skew + 180, .85],
  ] as const) {
    nodes.push({ id, at: point(reach * scale, axis + heading) });
    edges.push({
      id, from: "centre", to: id,
      section: { lanes: 2, laneWidth: 3.2, shoulder: .25, opposing: .5,
        walkLeft: 1.70, walkRight: 1.95, crossing: 1 },
    });
  }
  return { nodes, edges };
}
