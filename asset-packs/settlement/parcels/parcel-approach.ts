import { ContractFault } from "@scenurgy/contracts";
import type { DurableId } from "@scenurgy/contracts";
import type { OperationObservation } from "@scenurgy/telemetry";
import { checkGroundSurvey, planGroundApproach } from "../infrastructure/ground-approach";
import type {
  GroundApproach,
  GroundApproachLimits,
  GroundHeightGrid,
  GridHeading,
  ProtectedRect,
  SurveyedStation,
} from "../infrastructure/ground-approach";
import type { ParcelSite } from "./parcel-site";

/** The geometry is a linear-in-elevation cardinal strip, with square interior joins
 * and a flat final cap. It is not a driveability, cross-slope or collider contract. */
export const parcelApproachVersion = "settlement:parcel-approach/v1";
export type ParcelApproachRequest = Omit<GroundApproach, "end" | "arrival">;
export interface ParcelApproachGeometry {
  /** Read-back accepts an unknown wire version only to return an explicit unsupported result. */
  readonly version: string;
  readonly frame: DurableId;
  readonly sourceDigest: string;
  readonly stations: readonly SurveyedStation[];
  readonly halfWidthMm: number;
}
type Phase = "transport.parcel.plan" | "transport.parcel.verify";
export interface ParcelApproachLimits extends Omit<GroundApproachLimits, "observe"> {
  /** Separate read-back/output bound. An offered polyline is not trusted to be small. */
  readonly maxStations?: number;
  readonly observe?: (
    name: Phase | "transport.ground.approach",
  ) => Pick<OperationObservation, "finish">;
}
type Refusal =
  | {
      readonly kind: "Unknown";
      readonly reason:
        | "SurveyExtent"
        | "UnrepresentedPort"
        | "Heights"
        | "Reservations"
        | "GeometryVersion"
        | "Provenance";
    }
  | {
      readonly kind: "BudgetExceeded";
      readonly reason: "Samples" | "Reservations" | "Expansions" | "Stations";
    }
  | {
      readonly kind: "Rejected";
      readonly reason:
        | "PortBoundary"
        | "PortElevation"
        | "OpeningWidth"
        | "NoGridRoute"
        | "Width"
        | "Station"
        | "RepeatedStation"
        | "Endpoint"
        | "Heading"
        | "Grade"
        | "GroundContact"
        | "ReservationContact"
        | "ParcelContact";
    };
export type ParcelApproachResult =
  | Refusal
  | {
      readonly kind: "Bound";
      /** Owned snapshot of what was measured, not a reference to the candidate's arrays. */
      readonly geometry: ParcelApproachGeometry;
      readonly contact: SurveyedStation & {
        readonly arrival: GridHeading;
        readonly outward: GridHeading;
        readonly halfWidthMm: number;
      };
      /** Full, closed XZ sweeps in station order. Only the last cap terminates at the parcel face. */
      readonly footprints: readonly ProtectedRect[];
      readonly horizontalLengthMm: number;
      readonly maxRiseMm: number;
    };

const HARD_STATIONS = 8192;
const COORD = 2_147_483_647;
const opposite: Record<GridHeading, GridHeading> = {
  "+x": "-x",
  "-x": "+x",
  "+z": "-z",
  "-z": "+z",
};
const mm = (v: number): boolean => Number.isSafeInteger(v) && Math.abs(v) <= COORD;
const within = (r: ProtectedRect, area: ProtectedRect): boolean =>
  r.minXmm >= area.minXmm &&
  r.maxXmm <= area.maxXmm &&
  r.minZmm >= area.minZmm &&
  r.maxZmm <= area.maxZmm;
const touches = (a: ProtectedRect, b: ProtectedRect): boolean =>
  a.minXmm <= b.maxXmm && a.maxXmm >= b.minXmm && a.minZmm <= b.maxZmm && a.maxZmm >= b.minZmm;

interface Scope {
  readonly kind: "Surveyed";
  readonly request: GroundApproach;
  readonly extent: ProtectedRect;
  readonly maxStations: number;
}

/** Convert a port to a grid coordinate without snapping, transforming frames, or
 * inventing a missing elevation. Independent parcel-area suitability is a separate check. */
function scope(
  grid: GroundHeightGrid,
  spec: ParcelApproachRequest,
  site: ParcelSite,
  limits: ParcelApproachLimits,
): Scope | Refusal {
  const cap = limits.maxStations ?? HARD_STATIONS;
  if (!Number.isSafeInteger(cap) || cap < 0)
    throw new RangeError("Invalid frontage station budget");
  const over = checkGroundSurvey(grid, limits);
  if (over) return { kind: over.kind, reason: over.reason };
  const { originXmm, originZmm, spacingMm, columns, rows } = grid;
  if (
    !Number.isSafeInteger(spec.halfWidthMm) ||
    spec.halfWidthMm < 1 ||
    spec.halfWidthMm > spacingMm / 2 ||
    !Number.isSafeInteger(spec.maxGradePermille) ||
    spec.maxGradePermille < 0 ||
    spec.maxGradePermille > 1000 ||
    !Object.hasOwn(opposite, spec.departure) ||
    !Number.isSafeInteger(spec.start.x) ||
    !Number.isSafeInteger(spec.start.z) ||
    spec.start.x < 0 ||
    spec.start.x >= columns ||
    spec.start.z < 0 ||
    spec.start.z >= rows
  )
    throw new ContractFault(
      "InvalidRequirement",
      "/transport/frontage",
      "Invalid departure, width or grade",
    );
  if (!grid.protectedComplete) return { kind: "Unknown", reason: "Reservations" };
  if (site.frame !== grid.frame || site.sourceDigest !== grid.sourceDigest)
    return { kind: "Unknown", reason: "Provenance" };
  const p = site.access,
    r = site.footprint;
  if (
    ![p.xMm, p.yMm, p.zMm, p.halfWidthMm, r.minXmm, r.maxXmm, r.minZmm, r.maxZmm].every(mm) ||
    r.minXmm >= r.maxXmm ||
    r.minZmm >= r.maxZmm ||
    p.halfWidthMm < 1 ||
    !Object.hasOwn(opposite, p.outward)
  )
    return { kind: "Rejected", reason: "PortBoundary" };
  const eastWest = p.outward === "+x" || p.outward === "-x";
  // A center on a corner or the opposite face is not an opening. Require the entire
  // advertised frontage, not just the (possibly narrower) road, to fit this face.
  const onFace = eastWest
    ? p.xMm === (p.outward === "-x" ? r.minXmm : r.maxXmm) &&
      p.zMm - p.halfWidthMm >= r.minZmm &&
      p.zMm + p.halfWidthMm <= r.maxZmm
    : p.zMm === (p.outward === "-z" ? r.minZmm : r.maxZmm) &&
      p.xMm - p.halfWidthMm >= r.minXmm &&
      p.xMm + p.halfWidthMm <= r.maxXmm;
  if (!onFace) return { kind: "Rejected", reason: "PortBoundary" };
  if (p.halfWidthMm < spec.halfWidthMm) return { kind: "Rejected", reason: "OpeningWidth" };
  const extent = {
    minXmm: originXmm,
    minZmm: originZmm,
    maxXmm: originXmm + (columns - 1) * spacingMm,
    maxZmm: originZmm + (rows - 1) * spacingMm,
  };
  if (!within(r, extent)) return { kind: "Unknown", reason: "SurveyExtent" };
  const x = (p.xMm - originXmm) / spacingMm,
    z = (p.zMm - originZmm) / spacingMm;
  if (!Number.isInteger(x) || !Number.isInteger(z))
    return { kind: "Unknown", reason: "UnrepresentedPort" };
  const height = grid.heightsMm[z * columns + x];
  if (height === null || height === undefined) return { kind: "Unknown", reason: "Heights" };
  if (p.yMm !== height) return { kind: "Rejected", reason: "PortElevation" };
  if (spec.start.x === x && spec.start.z === z) return { kind: "Rejected", reason: "Endpoint" };
  if (cap < 2) return { kind: "BudgetExceeded", reason: "Stations" };
  return {
    kind: "Surveyed",
    extent,
    maxStations: Math.min(cap, HARD_STATIONS),
    request: { ...spec, end: { x, z }, arrival: opposite[p.outward] },
  };
}

/** All earlier segments, including their corners, must stay off the closed lot.
 * The actual last segment must abut one face along exactly the road's full width. */
function correctFrontage(r: ProtectedRect, final: boolean, site: ParcelSite, w: number): boolean {
  if (!final) return !touches(r, site.footprint);
  const p = site.access;
  switch (p.outward) {
    case "-x":
      return (
        r.maxXmm === p.xMm && r.minXmm < p.xMm && r.minZmm === p.zMm - w && r.maxZmm === p.zMm + w
      );
    case "+x":
      return (
        r.minXmm === p.xMm && r.maxXmm > p.xMm && r.minZmm === p.zMm - w && r.maxZmm === p.zMm + w
      );
    case "-z":
      return (
        r.maxZmm === p.zMm && r.minZmm < p.zMm && r.minXmm === p.xMm - w && r.maxXmm === p.xMm + w
      );
    case "+z":
      return (
        r.minZmm === p.zMm && r.maxZmm > p.zMm && r.minXmm === p.xMm - w && r.maxXmm === p.xMm + w
      );
  }
}

/** One OTel operation per public call; IDs, digests and station coordinates never become labels. */
function observed(
  limits: ParcelApproachLimits,
  phase: Phase,
  run: () => ParcelApproachResult,
): ParcelApproachResult {
  let op: Pick<OperationObservation, "finish"> | undefined;
  try {
    op = limits.observe?.(phase);
  } catch {
    /* No exporter may influence the route. */
  }
  let r: ParcelApproachResult | undefined;
  try {
    r = run();
    return r;
  } finally {
    try {
      op?.finish(r ? "ok" : "error", r?.kind === "Bound" ? r.kind : (r?.reason ?? "Invalid"), {
        "scenurgy.transport.stations": r?.kind === "Bound" ? r.geometry.stations.length : 0,
      });
    } catch {
      /* Preserve geometry when the exporter is offline. */
    }
  }
}

/**
 * Search for one width-aware, surveyed ground approach to the supplied parcel, then
 * independently read back the chosen centerline and its geometry-to-geometry join.
 * @param grid - Immutable, single-frame height and closed-reservation snapshot.
 * @param spec - Departure, travel direction, road half-width and maximum grade.
 * @param site - Offered parcel and measured outward-facing entrance in the same survey.
 * @param limits - Host-owned bounds and optional aggregate OpenTelemetry observer.
 * @returns Geometry plus measured frontage, or a refusal scoped to this finite input.
 */
export function planParcelApproach(
  grid: GroundHeightGrid,
  spec: ParcelApproachRequest,
  site: ParcelSite,
  limits: ParcelApproachLimits,
): ParcelApproachResult {
  return observed(limits, "transport.parcel.plan", () => {
    const s = scope(grid, spec, site, limits);
    if (s.kind !== "Surveyed") return s;
    const route = planGroundApproach(grid, s.request, limits, {
      admits: (sweep, final) =>
        within(sweep, s.extent) && correctFrontage(sweep, final, site, spec.halfWidthMm),
    });
    if (route.kind === "NoGridRoute") return { kind: "Rejected", reason: "NoGridRoute" };
    if (route.kind === "Unknown") return { kind: route.kind, reason: route.reason };
    if (route.kind === "BudgetExceeded") return { kind: route.kind, reason: route.reason };
    return measure(grid, site, s, {
      version: parcelApproachVersion,
      frame: route.frame,
      sourceDigest: route.sourceDigest,
      stations: route.stations,
      halfWidthMm: spec.halfWidthMm,
    });
  });
}

/**
 * Verify the actual path submitted for publication. No solver route flag, distance,
 * diagnostic metric, graph adjacency or builder-reported clearance counts as proof.
 * @param grid - Independently pinned ground and full-width exclusion snapshot.
 * @param spec - Required start, heading, width and grade.
 * @param site - Independently accepted parcel geometry and measured entrance.
 * @param geometry - Actual emitted versioned strip, not a proposed relationship.
 * @param limits - Hard and host read-back bounds apply before station iteration.
 * @returns Measured immutable-by-ownership output or an explicit refusal.
 */
export function verifyParcelApproach(
  grid: GroundHeightGrid,
  spec: ParcelApproachRequest,
  site: ParcelSite,
  geometry: ParcelApproachGeometry,
  limits: ParcelApproachLimits,
): ParcelApproachResult {
  return observed(limits, "transport.parcel.verify", () => {
    const s = scope(grid, spec, site, limits);
    return s.kind === "Surveyed" ? measure(grid, site, s, geometry) : s;
  });
}

function measure(
  grid: GroundHeightGrid,
  site: ParcelSite,
  s: Scope,
  g: ParcelApproachGeometry,
): ParcelApproachResult {
  if (g.version !== parcelApproachVersion) return { kind: "Unknown", reason: "GeometryVersion" };
  if (g.frame !== grid.frame || g.sourceDigest !== grid.sourceDigest)
    return { kind: "Unknown", reason: "Provenance" };
  const w = s.request.halfWidthMm,
    step = grid.spacingMm,
    n = g.stations.length;
  if (g.halfWidthMm !== w) return { kind: "Rejected", reason: "Width" };
  if (n > s.maxStations) return { kind: "BudgetExceeded", reason: "Stations" };
  if (n < 2) return { kind: "Rejected", reason: "Endpoint" };
  const footprints: ProtectedRect[] = [],
    stations: SurveyedStation[] = [],
    visited = new Set<number>();
  let previous: SurveyedStation | undefined,
    maxRiseMm = 0;
  for (let i = 0; i < n; i++) {
    const p = g.stations[i],
      final = i === n - 1;
    if (p === undefined || ![p.xMm, p.yMm, p.zMm].every(mm))
      return { kind: "Rejected", reason: "Station" };
    const col = (p.xMm - grid.originXmm) / step,
      row = (p.zMm - grid.originZmm) / step;
    if (
      !Number.isInteger(col) ||
      !Number.isInteger(row) ||
      col < 0 ||
      col >= grid.columns ||
      row < 0 ||
      row >= grid.rows
    )
      return { kind: "Rejected", reason: "Station" };
    if (
      (i === 0 && (col !== s.request.start.x || row !== s.request.start.z)) ||
      (final && (p.xMm !== site.access.xMm || p.zMm !== site.access.zMm))
    )
      return { kind: "Rejected", reason: "Endpoint" };
    const index = row * grid.columns + col,
      h = grid.heightsMm[index];
    if (h === null || h === undefined) return { kind: "Unknown", reason: "Heights" };
    if (h !== p.yMm) return { kind: "Rejected", reason: "GroundContact" };
    if (visited.has(index)) return { kind: "Rejected", reason: "RepeatedStation" };
    visited.add(index);
    if (previous !== undefined) {
      const dx = p.xMm - previous.xMm,
        dz = p.zMm - previous.zMm;
      if (!((dx === 0 && Math.abs(dz) === step) || (dz === 0 && Math.abs(dx) === step)))
        return { kind: "Rejected", reason: "Station" };
      const heading: GridHeading = dx > 0 ? "+x" : dx < 0 ? "-x" : dz > 0 ? "+z" : "-z";
      if ((i === 1 && heading !== s.request.departure) || (final && heading !== s.request.arrival))
        return { kind: "Rejected", reason: "Heading" };
      const rise = Math.abs(h - previous.yMm);
      if (rise * 1000 > s.request.maxGradePermille * step)
        return { kind: "Rejected", reason: "Grade" };
      maxRiseMm = Math.max(maxRiseMm, rise);
      // Reconstruct the strip from the submitted XYZ, independent of the search queue.
      // Closed intervals make a one-mm graze an actual conflict. At the last interval
      // only its receiving cap is flat; the previous turn still has its square join.
      const sweep = {
        minXmm: Math.min(previous.xMm, p.xMm) - (final && dx < 0 ? 0 : w),
        maxXmm: Math.max(previous.xMm, p.xMm) + (final && dx > 0 ? 0 : w),
        minZmm: Math.min(previous.zMm, p.zMm) - (final && dz < 0 ? 0 : w),
        maxZmm: Math.max(previous.zMm, p.zMm) + (final && dz > 0 ? 0 : w),
      };
      if (!within(sweep, s.extent)) return { kind: "Unknown", reason: "SurveyExtent" };
      if (grid.protected.some((reservation) => touches(sweep, reservation)))
        return { kind: "Rejected", reason: "ReservationContact" };
      if (!correctFrontage(sweep, final, site, w))
        return { kind: "Rejected", reason: "ParcelContact" };
      footprints.push(sweep);
    }
    previous = { xMm: p.xMm, yMm: h, zMm: p.zMm };
    stations.push(previous);
  }
  return {
    kind: "Bound",
    geometry: {
      version: parcelApproachVersion,
      frame: grid.frame,
      sourceDigest: grid.sourceDigest,
      halfWidthMm: w,
      stations,
    },
    horizontalLengthMm: (n - 1) * step,
    maxRiseMm,
    footprints,
    contact: {
      xMm: site.access.xMm,
      yMm: site.access.yMm,
      zMm: site.access.zMm,
      arrival: s.request.arrival,
      outward: site.access.outward,
      halfWidthMm: w,
    },
  };
}
