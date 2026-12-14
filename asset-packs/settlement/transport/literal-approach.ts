import type { DurableId, Vec3 } from "@scenurgy/contracts";
import { verifyLevelRoad, verifyPlanarRoadRamp } from "@scenurgy/generation/routes/ramp";
import { verifyDirectedRoadNetwork } from "@scenurgy/generation/routes/road-network";
import type { RoadNetworkDemand } from "@scenurgy/generation/routes/road-network";
import type { BearingContributor, RoadBearingSurvey } from "./bearing";
import { extractBearingSource } from "./bearing-source";
import { proposeGroundedDistrictRoads } from "./grounded-district";
import type {
  GroundedDistrictChoice,
  GroundedDistrictRequest,
  GroundedDistrictSurvey,
} from "./grounded-district";
import { verifyLiteralRoadTransition } from "./literal-transition";
import type { LiteralTransitionRequest, LiteralTransitionSurvey } from "./literal-transition";
import { verifyRoadBed } from "./road-bed";

type Axis = 0 | 2;
type Link = RoadNetworkDemand["links"][number];
type Choice = Extract<GroundedDistrictChoice, { kind: "Proposed" }>;

/** Join a retained, already granted exact connector and landing to bounded lifted stock.
 * No old mesh is moved or interpreted as lattice stock. New candidates are chosen by the
 * regular grounded district solver, not by the literal transition. */
export interface LiteralApproachDemand {
  readonly transition: LiteralTransitionRequest;
  /** Coordinate of the first real lattice contact is transition.toMm. This ID gives
   * that contact a place in the shared graph; it is not an edge to the old source. */
  readonly entry: DurableId;
  /** Existing landing's far terminal, also a station of the new district. */
  readonly exit: { readonly id: DurableId; readonly atMm: Vec3 };
  /** A higher required lattice terminal reached on a real level deck after a ramp. */
  readonly destination: DurableId;
  readonly landingThicknessMm: number;
  readonly district: GroundedDistrictRequest;
  /** Exact separately reviewed policy. A forward old road is legal only
   * after proving an empty apron break and actual lower traffic protection. */
  readonly protectedCrossing?: true;
}

export interface LiteralApproachSurvey {
  /** Both actual retained old/wedge/landing streams, already re-opened under authority. */
  readonly retained: Omit<LiteralTransitionSurvey, "foundation"> & {
    readonly foundation: RoadBearingSurvey["foundation"];
  };
  readonly wedge: BearingContributor;
  /** Additional independently scoped claims, footing options and substrate owners.
   * Its admission must cover the region after the retained landing as one read lease. */
  readonly elevated: GroundedDistrictSurvey;
}

export type LiteralApproachEvidence =
  | {
      readonly kind: "Verified";
      /** Preserved, non-lattice physical prefix, ending before the first graph edge. */
      readonly literal: { readonly pavement: DurableId; readonly wedge: DurableId };
      /** Directed measured owner IDs, first the retained landing, then new stock. */
      readonly path: readonly DurableId[];
      readonly district: Choice;
    }
  | {
      readonly kind: "Unknown";
      readonly reason: "IncompleteSource" | "UnsupportedScope" | "BudgetExceeded";
    }
  | { readonly kind: "Rejected"; readonly reason: "Profile" | "LiteralContact" | "LandingBed" }
  | { readonly kind: "Unresolved"; readonly district: Exclude<GroundedDistrictChoice, Choice> };

// The host supplies a finite branch budget. Every additional measured leaf can also
// re-read the scoped native terrain, so this combined edition imposes a cumulative cap.
const phaseBudget = 64;
const streams = ["geometry", "collision"] as const;
const same = (a: Vec3, b: Vec3) => a.every((sample, k) => sample === b[k]);

/**
 * Exact face-domain disjointness for this narrow transport scope. Refuse an unobserved or
 * unrelated branch spanning the dividing plane rather than using its AABB as missing evidence.
 * @param owner - Actually indexed mesh pair. @param axis - Longitudinal coordinate.
 * @param limitM - Unrounded boundary in metres. @param sign - Admissible half-space.
 */
function inHalfspace(owner: Link["mesh"], axis: Axis, limitM: number, sign: number): boolean {
  return streams.every((stream) => {
    const { positions, indices } = owner[stream];
    return (
      indices.length > 0 &&
      indices.length <= 24576 &&
      indices.every((corner) => {
        const actual = positions[3 * corner + axis];
        return actual !== undefined && Number.isFinite(actual) && (actual - limitM) * sign >= 0;
      })
    );
  });
}

/** @param pavement - Complete old pavement, in the already authenticated
 * literal frame. @returns Whether a longitudinal break exists from beyond
 * the original rim through the entire apron. A triangle connecting across
 * either side counts even if no vertex itself lies in the open strip. The
 * far end is closed: an old lane at the landing is not a grade-separated
 * crossing. Unmeasured or malformed stream data proves nothing. */
function pavingBreak(
  pavement: Link["mesh"],
  axis: Axis,
  rimM: number,
  apronEndM: number,
  sign: number,
) {
  const run = sign * (apronEndM - rimM);
  return (
    run > 0 &&
    streams.every((stream) => {
      const { positions, indices } = pavement[stream];
      if (!indices.length || indices.length > 24576 || indices.length % 3) return false;
      for (let at = 0; at < indices.length; at += 3) {
        let near = Infinity,
          far = -Infinity;
        for (let k = 0; k < 3; k++) {
          const value = positions[3 * Number(indices[at + k]) + axis];
          if (value === undefined || !Number.isFinite(value)) return false;
          const advance = sign * (value - rimM);
          near = Math.min(near, advance);
          far = Math.max(far, advance);
        }
        if (far > 0 && near <= run) return false;
      }
      return true;
    })
  );
}

/** @param lane - Actual indexed lane. @param a - Required initial centre in mm.
 * @param b - Required other centre. @param network - Shared running profile.
 * @param survey - Independently retained soil and complete local obstacles in the same frame.
 * @param signal - Enclosing lifetime. @returns The actual clearance measurement or no data. */
function readPassage(
  lane: Link,
  a: Vec3,
  b: Vec3,
  network: Pick<RoadNetworkDemand, "frame" | "widthMm" | "headroomMm" | "gradePermille">,
  survey: LiteralApproachSurvey["retained"],
  signal?: AbortSignal,
) {
  const { frame, widthMm, headroomMm, gradePermille } = network;
  const section = { frame, fromMm: a, toMm: b, widthMm, headroomMm };
  const earth = extractBearingSource(
    { ...section, foundationId: survey.foundation.id },
    survey.foundation,
  );
  if (earth.kind === "Rejected" && earth.reason === "BudgetExceeded") return earth;
  if (earth.kind !== "Patch" || !survey.obstacles) return;
  const foreign = [earth.foundation, ...survey.obstacles];
  return lane.mode === "ramp"
    ? verifyPlanarRoadRamp(lane.mesh, foreign, { ...section, gradePermille }, signal)
    : verifyLevelRoad(lane.mesh, foreign, section, signal);
}

/**
 * Compose an independently measured literal prefix, whole landing bed and exact directed
 * route to a lifted deck. Ordinary stock remains on its 125 mm lattice; only the older
 * terminal/wedge use the precise local literal proof. A versioned grade-separated
 * crossing also needs a real empty apron break and protected forward lower traffic.
 * This does not claim previous approach rights, bends with turning pads, multi-page
 * occupancy, moving physics, or a World write.
 * @param demand - Exact scoped prefix and bounded new district alternatives.
 * @param survey - Fresh trusted read of the same frame and authority.
 * @param signal - Whole proposal lifetime.
 * @returns One verified supported choice, or no proof. Search is not global impossibility.
 */
export function proposeLiteralElevatedApproach(
  demand: LiteralApproachDemand,
  survey: LiteralApproachSurvey,
  signal?: AbortSignal,
): LiteralApproachEvidence {
  signal?.throwIfAborted();
  const { retained, wedge, elevated } = survey;
  const { entry, exit, destination, district, landingThicknessMm } = demand;
  const t = demand.transition;
  if (
    district.placementLimit > phaseBudget ||
    district.topologyLimit > phaseBudget ||
    (retained.obstacles?.length ?? 0) > 7
  )
    return { kind: "Unknown", reason: "BudgetExceeded" };
  if (!retained.obstacles) return { kind: "Unknown", reason: "IncompleteSource" };
  if (district.junctions.length) return { kind: "Unknown", reason: "UnsupportedScope" };

  const axis = t.toMm[0] !== exit.atMm[0] ? 0 : 2;
  const cross = axis === 0 ? 2 : 0;
  const startM = t.toMm[axis] / 1000;
  const endM = exit.atMm[axis] / 1000;
  const direction = Math.sign(endM - startM);
  if (
    !entry ||
    entry === exit.id ||
    entry === destination ||
    exit.id === destination ||
    district.stations.some(({ id }) => id === entry) ||
    t.frame !== district.frame ||
    t.widthMm !== district.widthMm ||
    !direction ||
    Math.sign(startM - t.fromM[axis]) !== direction ||
    t.toMm[cross] !== exit.atMm[cross] ||
    t.toMm[1] !== exit.atMm[1]
  )
    return { kind: "Rejected", reason: "Profile" };
  const literal = verifyLiteralRoadTransition(
    {
      ...t,
      gradePermille: Math.min(t.gradePermille, district.gradePermille),
      headroomMm: Math.max(t.headroomMm, district.headroomMm),
    },
    retained,
    wedge,
    signal,
  );
  if (literal.kind !== "Verified")
    return literal.kind === "Unknown"
      ? {
          kind: "Unknown",
          reason: literal.reason === "BudgetExceeded" ? literal.reason : "IncompleteSource",
        }
      : { kind: "Rejected", reason: "LiteralContact" };

  // Wedge bounds follow from the precise terminal proof. The old edition
  // still needs the full half-space. The versioned crossing joins nothing at
  // a remote 2D intersection: it first proves a completely empty strip on
  // the independently indexed original. The signed provider's protected
  // forward volumes then enter the same lane and footing verifiers below.
  const separated = demand.protectedCrossing
    ? !!elevated.protectedSpace?.length &&
      pavingBreak(retained.from, axis, t.fromM[axis], endM, direction)
    : inHalfspace(retained.from, axis, t.fromM[axis], -direction);
  if (
    !separated ||
    !inHalfspace(retained.to, axis, startM, direction) ||
    !inHalfspace(retained.to, axis, endM, -direction)
  )
    return { kind: "Unknown", reason: "IncompleteSource" };

  const landing: Link = {
    from: entry,
    to: exit.id,
    id: retained.to.id,
    mode: "level",
    traffic: "forward",
    mesh: retained.to,
  };
  const lower = { frame: t.frame, fromMm: t.toMm, toMm: exit.atMm, widthMm: district.widthMm };
  const earth = extractBearingSource(
    { ...lower, foundationId: retained.foundation.id },
    retained.foundation,
  );
  if (earth.kind !== "Patch")
    return {
      kind: "Unknown",
      reason: earth.reason === "BudgetExceeded" ? earth.reason : "IncompleteSource",
    };
  const footing = verifyRoadBed(
    { ...lower, road: landing.id, bed: earth.foundation.id, thicknessMm: landingThicknessMm },
    retained.to,
    earth.foundation,
    signal,
  );
  if (footing.kind !== "Verified")
    return footing.reason === "BudgetExceeded"
      ? { kind: "Unknown", reason: "BudgetExceeded" }
      : { kind: "Rejected", reason: "LandingBed" };
  if (
    verifyLevelRoad(
      landing.mesh,
      [earth.foundation, ...retained.obstacles],
      {
        ...lower,
        headroomMm: district.headroomMm,
      },
      signal,
    ).kind !== "Verified"
  )
    return { kind: "Unknown", reason: "IncompleteSource" };

  const known = new Set([
    retained.from.id,
    retained.to.id,
    wedge.id,
    retained.foundation.id,
    ...retained.obstacles.map(({ id }) => id),
  ]);
  if (district.corridors.some(({ lane }) => known.has(lane.id)))
    return { kind: "Rejected", reason: "Profile" };
  const measured = new WeakMap<RoadNetworkDemand, readonly DurableId[]>();
  const budget: { exceeded: boolean } = { exceeded: false };
  const result = proposeGroundedDistrictRoads(
    {
      ...district,
      required: [...district.required, { from: exit.id, to: destination }],
    },
    {
      ...elevated,
      admits(network) {
        if (!elevated.admits(network)) return false;
        const stop = new Map(network.stops.map(({ id, atMm }) => [id, atMm]));
        const gate = stop.get(exit.id),
          high = stop.get(destination);
        if (!gate || !same(gate, exit.atMm) || !high || high[1] <= gate[1]) return false;

        // Exact lattice endpoints have no epsilon: all lanes are independently
        // measured, including the one between old paving and the new grade.
        const through = verifyDirectedRoadNetwork(
          {
            ...network,
            stops: [{ id: entry, atMm: t.toMm }, ...network.stops],
            links: [landing, ...network.links],
            required: [...network.required, { from: entry, to: destination }],
          },
          signal,
        );
        if (through.kind !== "Verified") {
          if (through.reason === "BudgetExceeded") budget.exceeded = true;
          return false;
        }
        const path = through.paths.at(-1);
        const lanes = new Map(network.links.map((lane) => [lane.id, lane]));
        const last = path?.at(-1);
        if (
          !path ||
          path[0] !== landing.id ||
          !last ||
          lanes.get(last)?.mode !== "level" ||
          !path.some((owner) => lanes.get(owner)?.mode === "ramp")
        )
          return false;
        for (const lane of network.links) {
          signal?.throwIfAborted();
          const a = stop.get(lane.from),
            b = stop.get(lane.to);
          if (!a || !b || !inHalfspace(lane.mesh, axis, endM, direction)) return false;
          // District proof accounts for other roadway owners; this additional scope checks
          // actual soil and obstructions, not just the newly planned neighbouring routes.
          const proof = readPassage(lane, a, b, network, retained, signal);
          if (proof?.kind === "Rejected" && proof.reason === "BudgetExceeded")
            budget.exceeded = true;
          if (proof?.kind !== "Verified") return false;
        }
        measured.set(network, path);
        return true;
      },
    },
    signal,
  );
  if (result.kind !== "Proposed")
    return budget.exceeded
      ? { kind: "Unknown", reason: "BudgetExceeded" }
      : { kind: "Unresolved", district: result };
  const path = measured.get(result.value.network);
  const bearings = result.supports.flatMap(({ proof }) => proof.bearings);
  const chosen = new Set([...known, ...result.value.network.links.map(({ id }) => id)]);
  if (!path) return { kind: "Unknown", reason: "IncompleteSource" };
  for (const { stock } of bearings) {
    signal?.throwIfAborted();
    // A support inherits no privilege from its lane. Its actual body must not
    // enter the original domain or alias a different load-path owner.
    if (chosen.has(stock.id) || !inHalfspace(stock, axis, endM, direction))
      return { kind: "Unknown", reason: "IncompleteSource" };
    chosen.add(stock.id);
  }
  return {
    kind: "Verified",
    literal: { pavement: literal.from, wedge: wedge.id },
    path,
    district: result,
  };
}
