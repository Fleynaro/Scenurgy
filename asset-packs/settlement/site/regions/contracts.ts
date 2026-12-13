import { validBankPair, type BankPair } from "./collector-banks";
import { validStreetFootprint, type StreetFootprint } from "./massing";
import { crossLinks } from "./cross-link";
import { validPublicLead, type PublicLead } from "./public-lead";
import { exactSeamPitch } from "./page-seam";
import type { SignedPlanTrace } from "./decision-trace";
import type { ColdDistrictMeasurements } from "./cold-measurement";
import type { Catalog } from "@scenurgy/contracts";
import type { SiteStockRegistry } from "../../builders/site/stock";
import type { Cell, SitePlacement, SiteStyle } from "../model";
import type { SiteFrontier } from "../frontier";
import {
  validPromenadeWalks,
  promenadeFrame,
  promenadeRun,
  promenadeClear,
  samePromenade,
  type Promenade,
} from "./promenade";
import { admissibleRim, sameRim } from "./urban-rim";
import {
  installedStreetLanes,
  installedStreetJunctions,
  installedSharedGrade,
  installedPageSeam,
  installedSideSeam,
  installedUrbanPairs,
  installedUrbanRims,
  installedPromenade,
  installedPromenadeWalk,
  installedUrbanContinuity,
  installedUrbanWallShare,
  installedUrbanBearing,
  installedUrbanGap,
  installedUrbanFootprint,
  installedUrbanLink,
  installedPublicLead,
  installedUrbanBlocks,
  installedMixedFrontages,
} from "./connection-identity";

/** Increment the additive regional edition when placement, budgets or readback
 * semantics change. Historical closed surveys do not acquire a new default. */
export const regionalVersion = "site:regional/v1";
/** The original placement licence alone never authorizes new signed streets. */
export const avenueVersion = "site:avenue/v1";
/** V1's finite street spans at most 32 axial pages of eight stations
 * including both junctions. Never charge the distance between districts. */
export const avenueLimit = 256;
/** @param zone - Previously admitted local district key.
 * @returns Distinct from any old road or river port; only one new street per zone. */
export const avenueId = (zone: string) => "avenue:" + zone;
/** Regional V1 bounds each service group independently. A signed street
 * installation may amortise one sparse owner directory across districts.
 * Neither count increases the measured work or transfer limit on any page. */
export const frontageGroupLimit = 48;
/** Maximum distinct authored groups in one regional scan and verification account. */
export const frontageZoneLimit = 16;
export const blockPremisesLimit = 128;
/** Physical authoring grant, independent of free-flight addressing. */
export const regionalLimitM = 2 ** 24;

/** Half-open rectangles of signed station addresses, not floating-point metres
 * or offsets from a session's current display centre. */
export interface StationBox {
  /** Inclusive west and north corner. */ readonly min: Cell;
  /** Exclusive east and south corner. */ readonly end: Cell;
}

/** The host, not the submitted zoning data, provides this independent envelope. */
export interface RegionalGrant extends StationBox {
  /** Separate permission for dry, two-ended streets inside a requested zone. */
  readonly network?: typeof avenueVersion;
  /** Pinned semantic installation, independently linked on host and worker. */
  readonly catalog: string;
  /** Active signed detail generation algorithm. */
  readonly generation: string;
  /** Blocked by outside reservations. An empty list is explicit negative evidence. */
  readonly excluded: readonly StationBox[];
}

/** A demand for additional, distinct **street-facing** premises. A service can
 * be abstract; the requester need not name a recipe, a street or any coordinate
 * inside the supplied district. It grants no power over retained owners. */
export interface FrontageZone extends StationBox {
  /** One reciprocal grant for two dry outward termini; no water or earthworks. */
  readonly bank?: BankPair;
  /** Signed transverse between two actual public approaches. Requires
   * a matching declaration inside the neighbouring district. */
  readonly crossLink?: PublicLead;
  /** Bound the projected public alignment here; leave all other turns untouched. */ readonly publicLead?: PublicLead;
  /** Local identity; unrelated claims can be reordered without reseeding a plot. */
  readonly id: string;
  /** Registered catalog type or service, e.g. site:Shelter. */
  readonly type: string;
  /** Inclusive minimum and maximum **new** premises. */
  readonly count: Cell;
  /** Hard, metric width per opposed lane on all longitudinal collectors in this box. */
  readonly collectorLane?: number;
  /** Independent lane width between collectors, excluding terminal returns. */
  readonly transverseLane?: number;
  /** Explicit permission for two measured owners on one signed page inside
   * these exact bounds. Absence preserves the single-owner contract. */
  readonly subdivide?: true;
  /** Only this role consents to an equal-grade shared lateral shoulder.
   * The concession is never inherited by a second service in the volume. */
  readonly sharedGrade?: true;
  /** Allow a native foundation to extend by one street-facing row into the
   * neighbouring signed page. Neither unrelated roles nor old readers inherit it. */
  readonly pageSeam?: true;
  /** Also allow a lateral cut when the centre page can keep the entire
   * native threshold and landing. Never authorizes a second cut. */
  readonly sideSeam?: true;
  /** Optional simple signed station-corner polygon inside this grant.
   * All groups in the same exact bounds inherit its physical restrictions. */
  readonly outline?: readonly Cell[];
  /** Require real oblique frontage at the supplied street. Other services
   * with identical bounds share this obligation, never a second road. */
  readonly promenade?: Promenade;
  /** One optional preference per exact shared volume, not permission to
   * remove a park, reduce a setback or relocate a pinned building. */
  readonly continuity?: true;
  /** Hard fraction of the entire signed street occupied by measured ground
   * walls per side. This is not a share of the buildable station subset. */
  readonly wallShare?: number;
  /** Maximum unoccupied metres on each straight frontage. Includes all
   * central openings and both ends; the turning returns are not tangent. */
  readonly maxWallGap?: number;
  /** Exact minimum clear width in metres on either side, normal to the axis. */
  readonly walkWidth?: number;
  /** Exact native shell dimensions for this named group only. */ readonly footprint?: StreetFootprint;
  /** Optional storey interval. Without one use each supplier's ordinary default. */
  readonly floors?: Cell;
  /** Optional regional exception; absence inherits the original survey palette. */
  readonly style?: SiteStyle;
}

/** A checked recipe in signed space. These records belong to a terrain-detail
 * edition, not to the director's original assignment or simulation actor IDs. */
export interface StreetPlot {
  /** Zoning requirement realized by this plot. */ readonly zone: string;
  /** Verified public outlet; matching just a road material never suffices. */ readonly port: string;
  /** Exact dry landing shared with that road, in signed station units. */ readonly front: Cell;
  /** Fully labeled construction and grading recipe. The quarter turn owns
   * the rectangular pad and lip; by default the building follows it. */ readonly item: SitePlacement;
  /** Optional physical building +Z vector, in signed world XZ. Two exact
   * half-station differences, not floating degrees or a replacement for the
   * cardinal pad and landing direction. Only the signed metric edition can
   * derive this from a dry street chord and actual installed construction. */
  readonly frontNormal?: Cell;
  /** Millimetres toward the signed cardinal landing. The measured native
   * body and its door move together, never its pad, owner, or the public lip. */
  readonly advanceMm?: number;
}

/** @param value - Untrusted boundary representation.
 * @param bearing - Exact station spans are separately versioned.
 * @returns Only a possible, non-cardinal half-station chord. Structural checks
 * do not authorize the angle: the local verifier resamples its entire span. */
export function isStreetNormal(value: unknown, bearing = false): value is Cell {
  if (!Array.isArray(value) || value.length !== 2) return false;
  const x: unknown = value[0],
    z: unknown = value[1];
  if (
    typeof x !== "number" ||
    typeof z !== "number" ||
    !Number.isSafeInteger(x) ||
    !Number.isSafeInteger(z)
  )
    return false;
  const run = Math.max(Math.abs(x), Math.abs(z));
  const rise = Math.min(Math.abs(x), Math.abs(z));
  return (
    ((run === 8 || run === 12 || run === 16) && rise > 0 && 2 * rise <= run) ||
    (bearing && promenadeRun(run, rise, bearing) === run)
  );
}

/** A physical connection from already requested circulation to a signed street.
 * Ordered row-major stations include an unchanged interior road and the rim.
 * None of these identifiers buys permission to cross a reserved cell. */
export interface DryFeeder {
  readonly port: string;
  readonly cells: readonly number[];
}

/** A compressed signed street graph. The public arterial can bend, so
 * junction coordinates are read at each signed row, never extrapolated from
 * the first. All positions use the global signed station grid. */
export interface BlockStreets {
  /** Opposite enrolled hub centres, never an inferred opening on a retained graph. */
  readonly bank?: BankPair;
  /** Both recipients retain this exact transverse, never a guessed path. */
  readonly crossLink?: PublicLead;
  /** Finite axial demand on this exact measured outlet. */ readonly publicLead?: PublicLead;
  /** With two surveyed pedestrian anchors, rows are the endpoint return
   * streets and columns their extrema, not orthogonal collector positions. */
  readonly promenade?: Promenade;
  /** Optional clear sidewalk width; omission retains the original full setbacks. */
  readonly walkWidth?: number;
  /** For a polygon only: one inclusive [first,last] row interval per column.
   * Each end is a real cross street tied back to the visible public artery. */
  readonly spans?: readonly Cell[];
  /** Canonical first obligation in an exact shared volume. */ readonly zone: string;
  /** Exact commissioned lane width. Omission preserves the original pedestrian route. */
  readonly collectorLane?: number;
  /** Interior rows only. Both widths must fit, neither substitutes for the other. */
  readonly transverseLane?: number;
  /** Explicit permission for two measured owners on one signed page inside
   * these exact bounds. Absence preserves the single-owner contract. */
  readonly subdivide?: true;
  /** Original independently measured public road. */ readonly port: string;
  /** Stations along the arterial axis at which to run cross streets. */ readonly rows: readonly number[];
  /** Stations on the transverse axis at which to run parallel collectors. */ readonly columns: readonly number[];
}

/** One explicitly scoped exterior street. Endpoints are distinct unchanged
 * junctions on the original measured road. Every intervening station is new. */
export interface SignedAvenue {
  /** Requested parcel district containing this entire link and its shoulders. */
  readonly zone: string;
  /** Parent road, not an identity assigned by display order. */
  readonly port: string;
  /** Whole signed station addresses in travel order, both junctions included. */
  readonly cells: readonly Cell[];
}

/** Read-only references to the registered resolver and its actual constructors. */
export interface RegionKit {
  readonly metadata: Pick<Catalog, "lock" | "isSubtype" | "hasActiveType"> &
    Partial<Pick<Catalog, "packPin">>;
  readonly stock: SiteStockRegistry;
}

/** Complete authority and environmental evidence. No camera, paging, worker
 * index or world-sized station occupancy bitmap belongs in this contract. */
export interface RegionContext {
  /** Independently checked closed survey and signed boundary field. */
  readonly field: SiteFrontier;
  /** Private host capability; callers with only a survey cannot fabricate growth. */
  readonly grant: RegionalGrant;
  /** Trusted descriptors, type graph and local implementation registry. */
  readonly kit: RegionKit;
  /** Optional one-reopen native proof memo, never supplied by the wire or planner. */
  readonly coldGeometry?: ColdDistrictMeasurements;
  /** Attempt-local diagnostics; ignored by independent/cold source binding. */
  readonly decisions?: SignedPlanTrace;
}

/** A classified refusal is atomic. A partially assembled district is never returned. */
export type DistrictOutcome =
  | { readonly kind: "Planned"; readonly plots: readonly StreetPlot[] }
  | {
      readonly kind: "Unresolved";
      readonly reason:
        | "Authority"
        | "InvalidZones"
        | "NoFrontage"
        | "BudgetExceeded"
        | "Unsupported";
    };

/** Half-open membership: a station address on an east edge belongs to the next zone.
 * @param box - Verified bounded declaration. @param x - Signed column. @param z - Signed row.
 * @returns Whether this station is owned by the declaration. */
export function containsStation(box: StationBox, x: number, z: number): boolean {
  return x >= box.min[0] && x < box.end[0] && z >= box.min[1] && z < box.end[1];
}

/** @param a - One signed request box. @param b - Another bounded box.
 * @param shareExact - True only when the receiving author permits mixed counts in
 * an identical station box. This shares the search area, never a physical owner.
 * @returns Whether the two domains illegally intersect. Partial overlaps stay
 * forbidden; touching half-open edges do not share any station. */
export function frontageScopesConflict(a: StationBox, b: StationBox, shareExact = false): boolean {
  return (
    a.min[0] < b.end[0] &&
    a.end[0] > b.min[0] &&
    a.min[1] < b.end[1] &&
    a.end[1] > b.min[1] &&
    !(
      shareExact &&
      a.min[0] === b.min[0] &&
      a.min[1] === b.min[1] &&
      a.end[0] === b.end[0] &&
      a.end[1] === b.end[1]
    )
  );
}

/** @param pitch - Survey station width. @param lane - Width of one of two full travel lanes.
 * @returns Whether the requested cross-section has room for a 12 cm edge
 * stone and a full metre of walking space on **each** side. No clipping. */
export function fitsCollectorLane(pitch: number, lane: unknown): lane is number {
  return (
    typeof lane === "number" &&
    Number.isFinite(lane) &&
    lane >= 2.8 &&
    lane <= 3.75 &&
    pitch >= 2 * (lane + 1.12)
  );
}

function validPromenade(zone: FrontageZone, field: SiteFrontier, bearing: boolean) {
  const line = promenadeFrame(zone.promenade, bearing);
  return !!(
    line &&
    zone.promenade &&
    zone.collectorLane === undefined &&
    zone.transverseLane === undefined &&
    zone.promenade.every((c) => containsStation(zone, ...c)) &&
    field.plan.style.period > 0.39 &&
    promenadeClear(field.plan.cellSize, line)
  );
}

/** Cheap shape and budget admission before enumerating any address interval.
 * @param context - The host's independent scope and compiler edition.
 * @param zones - Caller demands. The area budget counts only requested sites,
 * never the empty region separating them. @returns Classified error, if any. */
export function regionIssue({ grant, kit, field }: RegionContext, zones: readonly FrontageZone[]) {
  const list = (x: unknown): boolean => Array.isArray(x);
  const pair = (q: readonly number[]) =>
    list(q) && q.length === 2 && q.every((v) => Number.isSafeInteger(v) && Math.abs(v) <= 2 ** 30);
  const valid = (box: StationBox) =>
    pair(box.min) && pair(box.end) && box.min[0] < box.end[0] && box.min[1] < box.end[1];
  const bearing = installedUrbanBearing(kit, grant.catalog);
  const shareExact = installedMixedFrontages(kit, grant.catalog);
  const n = field.plan.size;
  if (
    grant.catalog !== kit.metadata.lock ||
    grant.generation !== regionalVersion ||
    !valid(grant) ||
    !list(grant.excluded) ||
    grant.excluded.length > 128 ||
    grant.excluded.some((b) => !valid(b))
  )
    return "Authority";
  if (!list(zones) || zones.length < 1 || zones.length > frontageZoneLimit) return "InvalidZones";
  let sites = 0,
    limit = 0;
  const seen: FrontageZone[] = [];
  for (const zone of zones) {
    if (
      !valid(zone) ||
      typeof zone.id !== "string" ||
      typeof zone.type !== "string" ||
      !/^[A-Za-z][A-Za-z0-9_-]{0,31}$/.test(zone.id) ||
      !/^[A-Za-z][\w.-]*:[a-zA-Z][\w.-]*$/.test(zone.type) ||
      zone.type.length > 128 ||
      !pair(zone.count) ||
      (zone.crossLink !== undefined &&
        (!installedUrbanLink(kit, grant.catalog) || !validPublicLead(zone.crossLink))) ||
      (zone.publicLead !== undefined &&
        (!installedPublicLead(kit, grant.catalog) ||
          !validPublicLead(zone.publicLead) ||
          zone.publicLead.some((c) => !containsStation(zone, ...c)) ||
          seen.some((old) => old.publicLead && containsStation(old, ...zone.min)))) ||
      (zone.continuity !== undefined &&
        (!Object.is(zone.continuity, true) || !installedUrbanContinuity(kit, grant.catalog))) ||
      (zone.wallShare !== undefined && !installedUrbanWallShare(kit, grant.catalog)) ||
      (zone.maxWallGap !== undefined && !installedUrbanGap(kit, grant.catalog)) ||
      (zone.walkWidth !== undefined && !installedPromenadeWalk(kit, grant.catalog)) ||
      (zone.footprint !== undefined &&
        (!installedUrbanFootprint(kit, grant.catalog) || !validStreetFootprint(zone.footprint))) ||
      (zone.promenade !== undefined &&
        (!installedPromenade(kit, grant.catalog) ||
          !validPromenade(zone, field, bearing) ||
          seen.some(
            (old) =>
              containsStation(old, ...zone.min) &&
              (old.collectorLane !== undefined ||
                old.transverseLane !== undefined ||
                (old.promenade && !samePromenade(old.promenade, zone.promenade))),
          ))) ||
      ((zone.collectorLane !== undefined || zone.transverseLane !== undefined) &&
        seen.some((old) => old.promenade && containsStation(old, ...zone.min))) ||
      (zone.outline !== undefined &&
        (!installedUrbanRims(kit, grant.catalog) ||
          !admissibleRim(zone, zone.outline) ||
          seen.some(
            (old) =>
              old.outline !== undefined &&
              containsStation(old, ...zone.min) &&
              !sameRim(old.outline, zone.outline ?? []),
          ))) ||
      (zone.sharedGrade !== undefined &&
        (!Object.is(zone.sharedGrade, true) ||
          !zone.subdivide ||
          !installedSharedGrade(kit, grant.catalog))) ||
      (zone.sideSeam !== undefined &&
        (!Object.is(zone.sideSeam, true) ||
          !zone.pageSeam ||
          !installedSideSeam(kit, grant.catalog))) ||
      (zone.pageSeam !== undefined &&
        (!Object.is(zone.pageSeam, true) ||
          !zone.subdivide ||
          !exactSeamPitch(field.plan.cellSize) ||
          !installedPageSeam(kit, grant.catalog))) ||
      (zone.subdivide !== undefined &&
        (!Object.is(zone.subdivide, true) || !installedUrbanPairs(kit, grant.catalog))) ||
      (zone.collectorLane !== undefined &&
        (!installedStreetLanes(kit, grant.catalog) ||
          !fitsCollectorLane(field.plan.cellSize, zone.collectorLane) ||
          seen.some(
            (old) =>
              old.collectorLane !== undefined &&
              old.collectorLane !== zone.collectorLane &&
              containsStation(old, ...zone.min),
          ))) ||
      (zone.transverseLane !== undefined &&
        (!installedStreetJunctions(kit, grant.catalog) ||
          !fitsCollectorLane(field.plan.cellSize, zone.transverseLane) ||
          seen.some(
            (old) =>
              old.transverseLane !== undefined &&
              old.transverseLane !== zone.transverseLane &&
              containsStation(old, ...zone.min),
          ))) ||
      zone.count[0] < 1 ||
      zone.count[0] > zone.count[1] ||
      (zone.floors !== undefined &&
        (!pair(zone.floors) ||
          zone.floors[0] < 1 ||
          zone.floors[0] > zone.floors[1] ||
          zone.floors[1] > 12)) ||
      (zone.style !== undefined &&
        (!Number.isFinite(zone.style.hue) ||
          zone.style.hue < 0 ||
          zone.style.hue > 360 ||
          ![zone.style.period, zone.style.richness].every(
            (v) => Number.isFinite(v) && v >= 0 && v <= 1,
          ))) ||
      seen.some((old) => old.id === zone.id || frontageScopesConflict(old, zone, shareExact))
    )
      return "InvalidZones";
    if (
      !containsStation(grant, ...zone.min) ||
      !containsStation(grant, zone.end[0] - 1, zone.end[1] - 1) ||
      frontageScopesConflict(zone, { min: [0, 0], end: [n, n] })
    )
      return "Authority";
    seen.push(zone);
    // Charge each obligation's scans, even when its land is also searched
    // for a different use. Mixed counts do not multiply any work budget.
    sites += (zone.end[0] - zone.min[0]) * (zone.end[1] - zone.min[1]);
    limit += zone.count[1];
    if (
      sites > 16384 ||
      zone.count[1] > frontageGroupLimit ||
      limit > (installedUrbanBlocks(kit, grant.catalog) ? blockPremisesLimit : frontageGroupLimit)
    )
      return "BudgetExceeded";
  }
  // A public alignment cannot acquire a new street licence implicitly.
  // Check siblings only after all numeric boxes have been admitted.
  if (
    seen.some(
      (z) =>
        z.publicLead &&
        !seen.some(
          (q) =>
            containsStation(q, ...z.min) &&
            (q.promenade || q.subdivide || q.collectorLane !== undefined || q.outline),
        ),
    )
  )
    return "InvalidZones";
  if (!validBankPair({ grant, kit, field }, seen) || !crossLinks(seen)) return "InvalidZones";
  if (!validPromenadeWalks(seen, field.plan.cellSize, bearing)) return "InvalidZones";
  // Mixed-use groups may provide the two axes independently. After the
  // disjoint-or-identical scope proof, this minimum identifies one volume.
  if (
    seen.some(
      (z) =>
        z.transverseLane !== undefined &&
        !seen.some((g) => g.collectorLane !== undefined && containsStation(g, ...z.min)),
    )
  )
    return "InvalidZones";
  return undefined;
}

/** A slot is a directed edge, not the number of previously successful placements.
 * @param zone - Local stable district key. @param front - Signed landing.
 * @param turn - Outward facade yaw. @returns Identity disjoint from local role keys. */
export function plotId(zone: string, front: Cell, turn: number) {
  return ["frontage", zone, front[0], front[1], turn].join(":");
}
