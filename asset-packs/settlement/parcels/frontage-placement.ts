import { canonicalJson, ContractFault } from "@scenurgy/contracts";
import type { DurableId } from "@scenurgy/contracts";
import type { OperationObservation } from "@scenurgy/telemetry";
import type { ProtectedRect, SurveyedStation } from "../infrastructure/ground-approach";
import { containsRect, inward, placeAt, strip } from "./frontage-geometry";
import type { FrontageGeometry, FrontageProfile } from "./frontage-geometry";
import { checkLevelSupport } from "./level-support";
import type { CellAllowance, FrontageSupportGrid } from "./level-support";
import { parcelApproachVersion } from "./parcel-approach";
import type { ParcelApproachGeometry } from "./parcel-approach";
import type { ParcelSite } from "./parcel-site";

export type { FrontageConnector, FrontageProfile } from "./frontage-geometry";
export type { FrontageSupportGrid, LevelSupportGrid } from "./level-support";
export { checkLevelSupport } from "./level-support";

/** This identity covers the geometric interface and its discrete search convention, not a World lock. */
export const frontagePlacementVersion = "settlement:level-frontage-placement/v1";

/** Scoped evidence for this geometric choice, not permission to write the World. A caller
 * cannot replay matching local coordinates under a different terrain or site projection pin. */
export interface FrontagePlacement extends FrontageGeometry {
  readonly version: typeof frontagePlacementVersion;
  readonly frame: DurableId;
  readonly terrainDigest: string;
  readonly sourceDigest: string;
}

export interface FrontagePlacementRequest {
  /** Independently supplied, read-scoped frame and exact terrain and parcel survey pins. */
  readonly frame: DurableId;
  readonly terrainDigest: string;
  readonly sourceDigest: string;
  /** An already admitted parcel and port. This provider cannot enlarge them or grant occupancy. */
  readonly parcel: ParcelSite;
  readonly approach: ParcelApproachGeometry;
  /** Actual emitted sweeps in station order. A convenient final point alone is not an approach. */
  readonly footprints: readonly ProtectedRect[];
  /** Independently authorized start; do not derive this anchor from untrusted offered geometry. */
  readonly start: SurveyedStation;
  readonly profile: FrontageProfile;
  /** Positive candidate setbacks from the entrance plane. Unordered compared by metric value. */
  readonly insetsMm: readonly number[];
}

type SinglePlacementPhase =
  | "settlement.placement.frontage.plan"
  | "settlement.placement.frontage.verify";
type EnumerationPhase = "settlement.placement.frontage.enumerate";

/** Common host envelope. Existing planner/verifier observers do not have to handle the new phase. */
export interface FrontagePlacementOptions<
  Phase extends SinglePlacementPhase | EnumerationPhase = SinglePlacementPhase,
> {
  /** Upper bounds on attempted placements and touched terrain cells across the entire invocation. */
  readonly maxTrials?: number;
  readonly maxCells?: number;
  readonly signal?: AbortSignal;
  readonly observe?: (phase: Phase) => Pick<OperationObservation, "finish">;
}

type Refusal =
  | {
      readonly kind: "Rejected";
      readonly reason: "Geometry" | "Frontage" | "Approach" | "NoAdmittedInset" | "Candidate";
    }
  | {
      readonly kind: "Unknown";
      readonly reason: "Provenance" | "Surface" | "ApproachEdition" | "LevelSupport";
    }
  | { readonly kind: "BudgetExceeded"; readonly reason: "Domain" | "Trials" | "Cells" | "Stations" }
  | { readonly kind: "Cancelled"; readonly reason: "Aborted" };
export type FrontagePlacementResult =
  | Refusal
  | { readonly kind: "Placed"; readonly placement: FrontagePlacement };

/** Finite, geometric alternatives only. A completed empty domain is limited to this profile,
 * request and pinned grid; it says nothing about other profiles, algorithms or the wider World. */
export type FrontagePlacementEnumeration = {
  /** Physically supported candidates in unique increasing inset order, each with its own geometry. */
  readonly placements: readonly FrontagePlacement[];
} & (
  | { readonly complete: true; readonly outcome: { readonly kind: "Enumerated" } }
  | { readonly complete: false; readonly outcome: Refusal }
);

const hard = { domain: 256, stations: 256, cells: 1_048_576 };
const mm = (n: number): boolean => Number.isSafeInteger(n) && Math.abs(n) <= 2_147_483_647;
const pin = (s: string): boolean => s.length === 64 && /^[0-9a-f]+$/u.test(s);
const aborted = { kind: "Cancelled", reason: "Aborted" } as const;
const invalidGeometry = { kind: "Rejected", reason: "Geometry" } as const;
const badApproach = { kind: "Rejected", reason: "Approach" } as const;
const different = { kind: "Rejected", reason: "Candidate" } as const;
const isRect = (r: ProtectedRect): boolean =>
  [r.minXmm, r.maxXmm, r.minZmm, r.maxZmm].every(mm) && r.minXmm < r.maxXmm && r.minZmm < r.maxZmm;
const sameRect = (a: ProtectedRect, b: ProtectedRect): boolean =>
  a.minXmm === b.minXmm && a.maxXmm === b.maxXmm && a.minZmm === b.minZmm && a.maxZmm === b.maxZmm;

/** @param r - Immutable typed context with the actual emitted full-width route.
 * @param g - Accepted readback of one terrain projection.
 * @returns The identical continuous level strip only when ALL sampled stations and actual interval
 * rectangles agree with the independently admitted start and terminal port. No diagonal shortcuts. */
function approach(
  r: FrontagePlacementRequest,
  g: FrontageSupportGrid,
): Refusal | { kind: "Strip"; bounds: ProtectedRect } {
  const { parcel, start, profile, approach: path, footprints } = r;
  const port = parcel.access,
    site = parcel.footprint,
    w = path.halfWidthMm;
  if (
    !mm(start.xMm) ||
    !mm(start.yMm) ||
    !mm(start.zMm) ||
    !mm(port.xMm) ||
    !mm(port.yMm) ||
    !mm(port.zMm) ||
    !isRect(site) ||
    !mm(port.halfWidthMm) ||
    port.halfWidthMm <= 0 ||
    !["-x", "+x", "-z", "+z"].includes(port.outward)
  )
    return invalidGeometry;
  const axis = inward(port.outward);
  const edge = axis.x !== 0 ? port.xMm : port.zMm;
  const expected =
    axis.x === 1
      ? site.minXmm
      : axis.x === -1
        ? site.maxXmm
        : axis.z === 1
          ? site.minZmm
          : site.maxZmm;
  if (edge !== expected || !containsRect(site, strip(port, axis, 0, 0, port.halfWidthMm)))
    return { kind: "Rejected", reason: "Frontage" };
  if (path.version !== parcelApproachVersion) return { kind: "Unknown", reason: "ApproachEdition" };
  const n = path.stations.length,
    step = g.spacingMm;
  if (n > hard.stations || footprints.length >= hard.stations)
    return { kind: "BudgetExceeded", reason: "Stations" };
  if (
    n < 2 ||
    footprints.length !== n - 1 ||
    !mm(w) ||
    w < profile.openingHalfWidthMm ||
    w > port.halfWidthMm ||
    w * 2 > step ||
    start.yMm !== port.yMm ||
    !Number.isInteger((start.xMm - g.originXmm) / step) ||
    !Number.isInteger((start.zMm - g.originZmm) / step) ||
    start.xMm + axis.x * (n - 1) * step !== port.xMm ||
    start.zMm + axis.z * (n - 1) * step !== port.zMm
  )
    return badApproach;
  for (let i = 0; i < n; i++) {
    const p = path.stations[i],
      d = i * step;
    if (
      !p ||
      p.xMm !== start.xMm + axis.x * d ||
      p.zMm !== start.zMm + axis.z * d ||
      p.yMm !== port.yMm
    )
      return badApproach;
    if (i > 0) {
      // Interior square caps are shared; the final cap stops on the entrance plane without
      // running under the shell. The first cap extends out by its full half-width too.
      const actual = footprints[i - 1];
      if (
        !actual ||
        !sameRect(actual, strip(start, axis, d - step - w, d + (i === n - 1 ? 0 : w), w))
      )
        return badApproach;
    }
  }
  return { kind: "Strip", bounds: strip(start, axis, -w, (n - 1) * step, w) };
}

/** @param result - Measured local cell read. @returns No refusal on a sufficient proof; a marginal
 * cell is unknown, not evidence that no other specialist could support that geometry. */
function surfaceFailure(result: ReturnType<typeof checkLevelSupport>): Refusal | undefined {
  switch (result) {
    case "Level":
      return undefined;
    case "Unknown":
      return { kind: "Unknown", reason: "LevelSupport" };
    case "Cancelled":
      return aborted;
    case "BudgetExceeded":
      return { kind: "BudgetExceeded", reason: "Cells" };
  }
}

/** Bounds a hostile offered serialized descriptor before touching any of its fields. */
const witnessBounds = {
  maxBytes: 4096,
  maxDepth: 6,
  maxNodes: 100,
  maxArrayItems: 12,
  maxObjectFields: 12,
};
type Mode = { kind: "plan" } | { kind: "verify"; candidate: unknown } | { kind: "enumerate" };

/** Internal traversal state. For a single-selection operation, no refusal also means its first witness was found. */
interface ScanResult {
  readonly placements: readonly FrontagePlacement[];
  readonly refusal: Refusal | undefined;
}

/** @param grid - Scoped ground with independently attested topology. @param r - Accepted frame,
 * port and shell profile. @param mode - Fresh finite search, or readback of an already selected
 * assignment. @param cap - Attempt-wide trial allowance. @param work - Shared cell counter.
 * @param counters - Stable aggregate instrumentation only. @param placements - Private output
 * buffer for this call; only append fully measured geometry. @returns A classified stop or
 * undefined after the requested traversal (first, exact, or exhaustive) finished normally. */
function solve(
  grid: FrontageSupportGrid,
  r: FrontagePlacementRequest,
  mode: Mode,
  cap: number,
  work: CellAllowance,
  counters: { trials: number },
  placements: FrontagePlacement[],
): Refusal | undefined {
  if (work.signal?.aborted) return aborted;
  if (
    r.frame !== grid.frame ||
    r.frame !== r.parcel.frame ||
    r.frame !== r.approach.frame ||
    !pin(r.terrainDigest) ||
    r.terrainDigest !== grid.sourceDigest ||
    !pin(r.sourceDigest) ||
    r.sourceDigest !== r.parcel.sourceDigest ||
    r.sourceDigest !== r.approach.sourceDigest
  )
    return { kind: "Unknown", reason: "Provenance" };
  if (
    grid.surface !== "triangulatedCells" ||
    !mm(grid.spacingMm) ||
    grid.spacingMm <= 0 ||
    !mm(grid.originXmm) ||
    !mm(grid.originZmm)
  )
    return { kind: "Unknown", reason: "Surface" };
  const p = r.profile;
  if (
    ![p.depthMm, p.halfWidthMm, p.openingHalfWidthMm, p.overhangMm].every(mm) ||
    p.depthMm <= 0 ||
    p.halfWidthMm <= 0 ||
    p.openingHalfWidthMm <= 0 ||
    p.openingHalfWidthMm > p.halfWidthMm ||
    p.overhangMm < 0
  )
    return invalidGeometry;
  if (r.insetsMm.length > hard.domain) return { kind: "BudgetExceeded", reason: "Domain" };
  if (!r.insetsMm.every((i) => mm(i) && i > 0)) return invalidGeometry;
  const allowed = new Set(r.insetsMm);
  let trials: readonly number[];
  let offered: string | undefined;
  if (mode.kind === "verify") {
    // A forged candidate must never run an accessor or turn verification into a new search.
    try {
      offered = canonicalJson(mode.candidate, witnessBounds);
    } catch (e) {
      if (e instanceof ContractFault) return different;
      throw e;
    }
    const object = mode.candidate;
    if (object === null || typeof object !== "object") return different;
    const value: unknown = Object.getOwnPropertyDescriptor(object, "insetMm")?.value;
    if (typeof value !== "number" || !allowed.has(value)) return different;
    trials = [value];
  } else {
    trials = [...allowed].sort((a, b) => a - b);
  }
  const road = approach(r, grid);
  if (road.kind !== "Strip") return road;
  const port = r.parcel.access;
  const roadFailure = surfaceFailure(checkLevelSupport(grid, road.bounds, port.yMm, work));
  if (roadFailure) return roadFailure;
  let uncertain: Refusal | undefined;
  for (const inset of trials) {
    if (work.signal?.aborted) return aborted;
    if (counters.trials >= cap) return { kind: "BudgetExceeded", reason: "Trials" };
    counters.trials++;
    const placement: FrontagePlacement = {
      ...placeAt(port, port.outward, p, inset),
      version: frontagePlacementVersion,
      frame: r.frame,
      terrainDigest: r.terrainDigest,
      sourceDigest: r.sourceDigest,
    };
    if (
      !isRect(placement.roofBounds) ||
      !containsRect(r.parcel.footprint, placement.roofBounds) ||
      !containsRect(r.parcel.footprint, placement.connector.footprint)
    )
      continue;
    // The overhang must fit inside the permission but need not bear on the ground. Conversely,
    // every positive-area cell under the access strip AND pad must bear at the same entry level.
    const check =
      surfaceFailure(checkLevelSupport(grid, placement.connector.footprint, port.yMm, work)) ??
      surfaceFailure(checkLevelSupport(grid, placement.pad, port.yMm, work));
    if (check) {
      if (check.kind !== "Unknown") return check;
      uncertain = check;
      continue; // Another authorized pose might be wholly supported by known cells.
    }
    if (offered !== undefined && canonicalJson(placement, witnessBounds) !== offered)
      return different;
    placements.push(placement);
    // Only enumeration may look past a proven pose. The existing planner still stops at its
    // first witness and the verifier never searches outside its single, already-pinned inset.
    if (mode.kind !== "enumerate") return undefined;
  }
  // A failed conservative support probe is unknown even if other rows have known witnesses.
  // An exhaustive scan with no positives and no unknowns is a closed *local* domain.
  return uncertain;
}

/** @param grid - Scoped read, never World. @param r - Trusted typed hard bounds.
 * @param mode - First, exact, or exhaustive traversal. @param opts - Shared work envelope and optional
 * trace hook. @param phase - Fixed low-cardinality operation name. @returns Independently measured
 * poses and any refusal, unaffected by the diagnostics sink. */
function observed<Phase extends SinglePlacementPhase | EnumerationPhase>(
  grid: FrontageSupportGrid,
  r: FrontagePlacementRequest,
  mode: Mode,
  opts: FrontagePlacementOptions<Phase>,
  phase: Phase,
): ScanResult {
  const trials = opts.maxTrials ?? hard.domain,
    cells = opts.maxCells ?? hard.cells;
  if (![trials, cells].every((n) => Number.isSafeInteger(n) && n >= 0))
    throw new RangeError("Invalid frontage budget");
  const work: CellAllowance = {
    limit: Math.min(cells, hard.cells),
    visited: 0,
    ...(opts.signal ? { signal: opts.signal } : {}),
  };
  const counters = { trials: 0 };
  let span: Pick<OperationObservation, "finish"> | undefined;
  try {
    span = opts.observe?.(phase);
  } catch {
    /* Observability does not grant geometry authority. */
  }
  let result: ScanResult | undefined;
  try {
    const placements: FrontagePlacement[] = [];
    let refusal = solve(grid, r, mode, Math.min(trials, hard.domain), work, counters, placements);
    if (mode.kind === "enumerate" && (refusal?.kind === "Cancelled" || opts.signal?.aborted)) {
      // The final sample may itself trigger cancellation, after the last in-loop check. Fence the
      // entire attempt, never leak an earlier prefix from a retired branch to the logical solver.
      placements.length = 0;
      refusal = aborted;
    }
    if (mode.kind !== "enumerate" && refusal === undefined && placements.length === 0)
      refusal = { kind: "Rejected", reason: "NoAdmittedInset" };
    result = { placements, refusal };
    return result;
  } finally {
    try {
      span?.finish(
        result === undefined ? "error" : result.refusal?.kind === "Cancelled" ? "cancelled" : "ok",
        result === undefined
          ? "Failed"
          : (result.refusal?.reason ?? (mode.kind === "enumerate" ? "Enumerated" : "Placed")),
        {
          "scenurgy.frontage.trials": counters.trials,
          "scenurgy.frontage.cells": work.visited,
          // Preserve the historical planner/readback telemetry; aggregate only in the new operation.
          ...(mode.kind === "enumerate"
            ? { "scenurgy.frontage.placements": result?.placements.length ?? 0 }
            : {}),
        },
      );
    } catch {
      /* An unavailable collector cannot remove or invent a solution. */
    }
  }
}

/** @param result - Completion of a first-witness or exact-witness traversal.
 * @returns The unchanged single-result contract; neither API reports a list or samples a second pose. */
function singlePlacement(result: ScanResult): FrontagePlacementResult {
  if (result.refusal !== undefined) return result.refusal;
  const placement = result.placements[0];
  if (placement === undefined) throw new Error("Missing verified frontage placement");
  return { kind: "Placed", placement };
}

/** Enumerate every independently supported alternative within one finite host-assigned domain.
 * An unavailable terrain cell is not a negative fact, and a later real witness is still useful.
 * This provider never reads semantic fields, selects policy, chooses a ranking or commits a pose.
 * @param grid - Authorized ground evidence at one frame and terrain digest.
 * @param request - Pinned frontage, physical profile, and all permitted inset values in millimetres.
 * @param options - One shared trial/cell budget, cancellation fence and optional aggregate observation.
 * @returns Verified poses in increasing unique inset order. A refusal or limit leaves the domain
 * open; cancellation discards even retained witnesses. Completeness is scoped to the supplied inputs.
 */
export function enumerateFrontagePlacements(
  grid: FrontageSupportGrid,
  request: FrontagePlacementRequest,
  options: FrontagePlacementOptions<EnumerationPhase> = {},
): FrontagePlacementEnumeration {
  const { placements, refusal } = observed(
    grid,
    request,
    { kind: "enumerate" },
    options,
    "settlement.placement.frontage.enumerate",
  );
  const rows = Object.freeze(placements);
  return refusal === undefined
    ? { complete: true, outcome: { kind: "Enumerated" }, placements: rows }
    : { complete: false, outcome: refusal, placements: rows };
}

/** Propose the minimum feasible inset in the authorized finite domain; never emit World writes.
 * @param grid - Independently measured ground. @param request - Framed bound ports and available
 * degrees of freedom. @param options - Optional bounded work/diagnostics. @returns Geometric
 * placement including actual access triangles; no claims about a future shell's aperture. */
export function planFrontagePlacement(
  grid: FrontageSupportGrid,
  request: FrontagePlacementRequest,
  options: FrontagePlacementOptions = {},
): FrontagePlacementResult {
  return singlePlacement(
    observed(grid, request, { kind: "plan" }, options, "settlement.placement.frontage.plan"),
  );
}

/** @param grid - Fresh readback of the same immutable physical scope. @param request - Authoritative
 * pins and permitted variables. @param candidate - Untrusted detached actual candidate. @param options
 * - Scoped cancellation and work budget. @returns Fresh evidence for exactly its selected inset.
 * Replay will not replace it with another feasible choice or trust an earlier success flag. */
export function verifyFrontagePlacement(
  grid: FrontageSupportGrid,
  request: FrontagePlacementRequest,
  candidate: unknown,
  options: FrontagePlacementOptions = {},
): FrontagePlacementResult {
  return singlePlacement(
    observed(
      grid,
      request,
      { kind: "verify", candidate },
      options,
      "settlement.placement.frontage.verify",
    ),
  );
}
