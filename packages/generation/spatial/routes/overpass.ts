import type { DurableId } from "@scenurgy/contracts";
import { readFaces } from "./mesh";
import type { Face, Point, RouteMesh } from "./mesh";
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
 * Exact decoded road extent. Coordinates and lengths use the same integral
 * units as each source face; the caller owns decoding, provenance, and scope.
 */
export interface IndexedCrossingTier<K extends string> {
  readonly owner: K;
  readonly along: 0 | 2;
  readonly floor: number;
  readonly halfWidth: number;
  readonly headroom: number;
  readonly reach: number;
}

type IndexedCrossingRefusal =
  | { readonly reason: "InvalidCrossing" }
  | { readonly reason: RouteStripRefusal; readonly deck: Deck };

/**
 * Apply the same separate-tier clearance proof after a trusted source has
 * read final faces in an exact frame. Ordinary millimetre stock and literal
 * retained Float32 pavement both use this; neither is rounded to the other.
 * Surfaces qualify only for their own owner; every supplied solid can block
 * either tier. The caller runs the function independently for both streams.
 */
export function inspectGradeSeparatedStrips<K extends string>(
  sources: ReadonlyMap<K, readonly Face[]>,
  at: readonly [number, number],
  lower: IndexedCrossingTier<K>,
  upper: IndexedCrossingTier<K>,
): IndexedCrossingRefusal | undefined {
  if (
    lower.owner === upper.owner ||
    lower.along === upper.along ||
    (lower.along !== 0 && lower.along !== 2) ||
    (upper.along !== 0 && upper.along !== 2) ||
    ![...at, lower.floor, upper.floor].every(Number.isSafeInteger) ||
    ![lower, upper].every(({ halfWidth, headroom, reach }) =>
      [halfWidth, headroom, reach].every((n) => Number.isSafeInteger(n) && n > 0),
    ) ||
    upper.floor - lower.floor < lower.headroom ||
    lower.reach < upper.halfWidth ||
    upper.reach < lower.halfWidth
  )
    return { reason: "InvalidCrossing" };

  for (const [deck, tier] of [
    ["lower", lower],
    ["upper", upper],
  ] as const) {
    const { along, floor, halfWidth, reach, headroom, owner } = tier;
    const across = along === 0 ? 2 : 0;
    const [x, z] = at;
    const p = along === 0 ? x : z,
      q = along === 0 ? z : x;
    const u0 = p - reach,
      u1 = p + reach,
      v0 = q - halfWidth,
      v1 = q + halfWidth,
      roof = floor + headroom;
    if (![u0, u1, v0, v1, roof].every(Number.isSafeInteger)) return { reason: "InvalidCrossing" };
    const reason = inspectRouteStrip(sources, {
      support: {
        owner,
        patch: { normal: 1, sign: 1, plane: floor, u: along, v: across, u0, u1, v0, v1 },
      },
      clearance: {
        min: along === 0 ? [u0, floor, v0] : [v0, floor, u0],
        max: along === 0 ? [u1, roof, v1] : [v1, roof, u1],
        alongAxis: along,
        omitUpperX: false,
      },
    });
    if (reason) return { deck, reason };
  }
  return undefined;
}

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
    const tier = (owner: Deck, road: CrossingDeck, height: number): IndexedCrossingTier<Deck> => ({
      owner,
      along: road.axis === "x" ? 0 : 2,
      floor: height,
      halfWidth: demand[owner].widthMm,
      headroom: demand[owner].headroomMm * 2,
      reach: demand[owner].reachMm * 2,
    });
    const denial = inspectGradeSeparatedStrips(
      faces,
      [0, 0],
      tier("lower", lower, 0),
      tier("upper", upper, 2 * riseMm),
    );
    if (denial)
      return denial.reason === "InvalidCrossing"
        ? { kind: "Rejected", reason: denial.reason }
        : { kind: "Rejected", ...denial, stream };
  }
  return { kind: "Verified", relation: "independent", riseMm };
}
