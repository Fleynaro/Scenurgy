import type { DurableId } from "@scenurgy/contracts";
import { readFaces } from "./mesh";
import type { Axis, Face, Point, RouteMesh } from "./mesh";
import { inspectRouteStrip } from "./strip";
import type { RouteStripRefusal } from "./strip";

type Stream = "geometry" | "collision";
type Deck = "lower" | "upper";

/** A straight road station in a common authorized frame. Each deck has its own indexed
 * materializations; an overhead plate is not just an elevation from the road graph. */
export interface CrossingDeck {
  readonly id: DurableId;
  readonly frame: DurableId;
  readonly axis: "x" | "z";
  readonly floorMm: number;
  readonly geometry: RouteMesh;
  readonly collision: RouteMesh;
}

interface RoadProfile {
  readonly widthMm: number;
  readonly headroomMm: number;
  readonly reachMm: number;
}

export interface CrossingDemand {
  readonly frame: DurableId;
  /** XZ crossing centre in frame-space millimetres. */
  readonly atMm: readonly [x: number, z: number];
  readonly lower: RoadProfile;
  readonly upper: RoadProfile;
}

export type GradeSeparatedCrossing =
  | { readonly kind: "Verified"; readonly relation: "independent"; readonly riseMm: number }
  | {
      readonly kind: "Rejected";
      readonly reason: "InvalidCrossing" | "InvalidMesh" | RouteStripRefusal;
      readonly deck?: Deck;
      readonly stream?: Stream;
    };

const metric = (value: number) => Number.isSafeInteger(value * 2) && Math.abs(value) <= 65_536_000;
const direction = (axis: unknown): axis is "x" | "z" => axis === "x" || axis === "z";
const profile = (p: RoadProfile) =>
  Number.isSafeInteger(p.widthMm) &&
  [p.widthMm, p.headroomMm, p.reachMm].every((n) => n > 0 && n <= 64000 && metric(n));

/**
 * Certify an orthogonal deck crossing without manufacturing a junction. Both decks need
 * their own retaining surface in both streams; either owner's beams, side walls or supports
 * can invalidate the other road's clearance. The complete rectangular vehicle envelope is
 * checked, including the crossing itself, not just endpoint ray hits. This proves only
 * separate static passages. The planner must measure ramps separately for actual connections.
 * @param lower - Lower measured road landing/strip. @param upper - Crossing deck above it.
 * @param demand - Authoritative local frame and vehicle profiles. @param signal - Cancellation.
 * @returns Geometric crossing evidence containing no permitted-turn edges, or a scoped refusal.
 */
export function verifyGradeSeparatedCrossing(
  lower: CrossingDeck,
  upper: CrossingDeck,
  demand: CrossingDemand,
  signal?: AbortSignal,
): GradeSeparatedCrossing {
  signal?.throwIfAborted();
  if (
    !demand.frame ||
    lower.frame !== demand.frame ||
    upper.frame !== demand.frame ||
    !lower.id ||
    !upper.id ||
    lower.id === upper.id ||
    !direction(lower.axis) ||
    !direction(upper.axis) ||
    lower.axis === upper.axis ||
    ![...demand.atMm, lower.floorMm, upper.floorMm].every(metric) ||
    !profile(demand.lower) ||
    !profile(demand.upper)
  )
    return { kind: "Rejected", reason: "InvalidCrossing" };
  const riseMm = upper.floorMm - lower.floorMm;
  if (
    riseMm < demand.lower.headroomMm ||
    // The witness must extend across the entire *other* road, not certify a patch in one lane.
    demand.lower.reachMm < demand.upper.widthMm / 2 ||
    demand.upper.reachMm < demand.lower.widthMm / 2
  )
    return { kind: "Rejected", reason: "InvalidCrossing" };

  const [x, z] = demand.atMm;
  const origin: Point = [2 * x, 2 * lower.floorMm, 2 * z];
  for (const stream of ["geometry", "collision"] as const) {
    signal?.throwIfAborted();
    const a = readFaces(lower[stream], origin);
    if (typeof a === "string") return { kind: "Rejected", reason: a, deck: "lower", stream };
    const b = readFaces(upper[stream], origin);
    if (typeof b === "string") return { kind: "Rejected", reason: b, deck: "upper", stream };
    const faces = new Map<Deck, readonly Face[]>([
      ["lower", a],
      ["upper", b],
    ]);
    for (const [deck, road, height] of [
      ["lower", lower, 0],
      ["upper", upper, 2 * riseMm],
    ] as const) {
      const p = demand[deck];
      const along: Axis = road.axis === "x" ? 0 : 2;
      const across: Axis = along === 0 ? 2 : 0;
      const r = p.reachMm * 2;
      const w = p.widthMm;
      const top = height + p.headroomMm * 2;
      const reason = inspectRouteStrip(faces, {
        support: {
          owner: deck,
          patch: {
            normal: 1,
            sign: 1,
            plane: height,
            u: along,
            v: across,
            u0: -r,
            u1: r,
            v0: -w,
            v1: w,
          },
        },
        clearance: {
          min: along === 0 ? [-r, height, -w] : [-w, height, -r],
          max: along === 0 ? [r, top, w] : [w, top, r],
          alongAxis: along,
          omitUpperX: false,
        },
      });
      if (reason) return { kind: "Rejected", reason, stream, deck };
    }
  }
  return { kind: "Verified", relation: "independent", riseMm };
}
