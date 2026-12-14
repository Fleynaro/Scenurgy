import type { HabitatQuery, HabitatStation } from "@scenurgy/nature-pack/landscape";
import type { SpatialBudget } from "@scenurgy/spatial-solver";
import { siteBridgeLiftM, sitePathLiftM } from "./model";
import type { SiteItem, SiteRequest } from "./model";
import type { SiteStockRegistry } from "../builders/site/stock";
import type { Tile } from "./terrain";

/** A single installed surface owns a connected field. A plan cannot accidentally
 * combine two production algorithms across a seam or between writer and reader. */
export interface SiteGroundProvider {
  /** Optional commissioned ground preparation, never an inference about unseen strata. */
  readonly foundationBand?: "prepared-dry/v1";
  /** Qualified provider of the existing site:Surface type. */ readonly provider: string;
  /** Increment whenever the physical proposal or its interpretation changes. */ readonly version: string;
  /** Worker-local deterministic field. No World or renderer is passed. */
  readonly sample: (input: HabitatQuery) => HabitatStation;
  /** Optional station material/cover contract, independently fingerprinted.
   * Omitting it retains the exact historical survey mesh, even with a new field. */
  readonly finish?: "woodland/v1" | "woodland/v2" | "woodland/v3" | "woodland/v4" | "woodland/v5";
  /** Optional hydrograph owns grades, not water membership or road layout. */
  readonly drainage?: "headwaters/v1" | "headwaters/v2";
  /** Versioned interior water sheet. The hydrograph still owns every
   * surveyed head and the original clipping contract owns both banks. */
  readonly cascade?: "spill/v1";
  /** Strength of the bounded dry saddle correction, in [0,1]. Absent
   * or zero keeps the historical diagonal at every station. */
  readonly contour?: number;
  /** Optional dry incision pressure, in [0,1]. Never a cosmetic LOD choice. */
  readonly runnel?: number;
  /** Fraction of each complete dry stone chord to embed (0.10–0.45).
   * Absent retains the original horizontal cluster frame. */
  readonly rockBurial?: number;
  /** Seat each optical grass strip at its own dry facet; absent keeps
   * the historical clump-wide soil plane, including older off-axis roots. */
  readonly bladeSeat?: "facet/v1";
  /** Include the diagonal wet neighbours at bends of a free exterior
   * stream. No change to the original survey's hydrograph or reservations. */
  readonly bendCollar?: "diagonal/v1" | "screened/v2";
  /** Optional signed continuation in a free, disjoint river envelope.
   * Only the horizontal centreline can change, never the measured head. */
  readonly valleyCourse?: "guides/v1";
  /** Optional measured dry mineral support beside clipped water. */
  readonly bankSeat?: "clipped/v1";
  /** Resolve jittered stations on the actual half-quad diagonals of signed
   * pages. Absent means the original full-quad root height, even at a cut. */
  readonly rootSeat?: "halves/v1";
  /** Strength of the measured upslope crown response in [0,1]. Omit
   * for the exact open-grown profile, independent of the inherited slope. */
  readonly crownFit?: number;
  /** Optional response to the measured dry fan. V2 also constrains
   * autonomous shrubs on complete unreserved ground. */
  readonly crownFan?: "sectors/v1" | "sectors/v2";
  /** Optional height transition on free dry ground. The second edition
   * also grades the full approach at a subtractive ground joint. */
  readonly shoulder?: "upland/v1" | "upland/v2";
}

/** @param stock - Sealed grading and stock contracts.
 * @param item - Requested role or measured owner.
 * @returns Whether a cut needs a supported capsule on both sides of its
 * access station. Use the geometric contract, not a cave or preset name. */
export function needsLanding(stock: SiteStockRegistry, item: SiteItem): boolean {
  const row = stock.form(item.form);
  return (
    (stock.landscape?.shoulder === "upland/v2" || row?.approaches === "opposed/v1") &&
    item.entrance &&
    !!row?.groundJoint
  );
}

/** @param source - Registered and sealed trusted field. @param r - Metric domain.
 * @param seed - Candidate's deterministic world stream. @param x - Absolute station column.
 * @param z - Absolute station row. @param shore - Nearest known water distance in cells.
 * @returns Finite in-range scalar facts or an explicit installation failure. */
export function readGround(
  source: SiteGroundProvider,
  r: SiteRequest,
  seed: number,
  x: number,
  z: number,
  shore: number,
): HabitatStation {
  const p = source.sample({
    seed,
    x,
    z,
    shore,
    pitch: r.cellSize,
    extent: r.size * r.cellSize,
    relief: r.relief,
    vegetation: r.vegetation,
  });
  if (
    !(
      p.y >= 0 &&
      p.y <= r.relief &&
      p.vegetation >= 0 &&
      p.vegetation <= 1 &&
      p.rock >= 0 &&
      p.rock <= 1
    )
  )
    throw Error("Invalid installed site field");
  return p;
}

/** @param r - Survey with resolved numeric controls. @param wet - Whether its
 * provisional hydrograph has water. @returns A common free access elevation.
 * Only unconstrained pedestrian endpoints use it; hard and retained heights
 * take precedence. Keep dry construction at a foothill datum, or line up a
 * bank landing with the pedestrian deck when water may separate endpoints. */
export function freeLanding(r: SiteRequest, wet: boolean): number {
  return wet ? Math.min(r.relief, siteBridgeLiftM - sitePathLiftM) : r.relief * 0.24;
}

/** @param r - Checked survey. @param tiles - New proposal after actual grading.
 * @param fixed - Finite values mark hard elevations, reservation aprons and
 * observed supports. @param budget - The caller's cooperative planning allowance.
 * Round the cuts adjoining a real route or a foundation with a bounded
 * two-pass Manhattan envelope. This is NOT road grading or proof of walking
 * outside the path. It must never change a single bound height or guarantee
 * that a path is feasible. Retained surveys bypass this operation entirely. */
export function featherEarthwork(
  r: SiteRequest,
  tiles: Tile[],
  fixed: Float64Array,
  budget: SpatialBudget,
): void {
  const size = r.size,
    n = tiles.length;
  if (!r.relief) return;
  const source = (i: number, t: Tile) => t.road || Number.isFinite(fixed[i]);
  if (!tiles.some((t, i) => source(i, t))) return;
  budget.spend(6 * n);
  const max = new Float64Array(n).fill(Infinity);
  const min = new Float64Array(n).fill(-Infinity);
  // This slope is an artistic cut/fill shoulder, not a pedestrian gradient.
  // It permits a metre of crag per metre inland, rather than extending the
  // very low path grade to an entire river basin.
  const rise = r.cellSize * 0.87;
  const relax = (i: number, j: number) => {
    max[i] = Math.min(Number(max[i]), Number(max[j]) + rise);
    min[i] = Math.max(Number(min[i]), Number(min[j]) - rise);
  };
  for (let i = 0; i < n; i++) {
    const t = tiles[i];
    if (t && source(i, t)) max[i] = min[i] = t.y;
    if (i % size) relax(i, i - 1);
    if (i >= size) relax(i, i - size);
  }
  for (let i = n - 1; i >= 0; i--) {
    if ((i + 1) % size) relax(i, i + 1);
    if (i + size < n) relax(i, i + size);
    const t = tiles[i];
    if (!t || t.water || source(i, t)) continue;
    const hi = Number(max[i]),
      lo = Number(min[i]);
    // A pair of conflicting shoulder preferences never overrides two valid
    // hard peaks. Split the residual grade between them at a free station.
    t.y = hi < lo ? (hi + lo) / 2 : Math.min(hi, Math.max(lo, t.y));
  }
}
