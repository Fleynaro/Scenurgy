import { dice, pointInPolygon } from "../core";
import { featureBounds, pointBounds, spatialIndex } from "../core/spatial";
import { laneEnvelope } from "../core/era";
import type { District, Run, SurveyInput } from "./district";
import { address, distance, heading, interpolate, offset } from "./metric";
import { regionalAsphalt } from "./street-finish";
import type { StreetLink } from "./types";
import type { StreetGrade } from "./street-lift";
import type { Area, Bounds, Context, Surface, VectorMap, XZ } from "../contracts";

function streetRegion(c: Context) {
  return regionalAsphalt(c) ||
    (c.region === "american" && (c.era ?? "modern") === "modern" && (c.scifi ?? 0) <= 0.65);
}

type ParkIndex = (bounds: Bounds) => Area[];
const parkSources = new WeakMap<VectorMap, ParkIndex>();

/** @param map - The same immutable authored drawing window used by the street survey.
 * @returns A spatial query of explicitly opted-in park fields, never inherited or inferred demand.
 */
function parkIndex(map: VectorMap) {
  const prior = parkSources.get(map);
  if (prior) return prior;
  const index = spatialIndex(map.features.flatMap((f) =>
    f.kind === "area" && f.role === "field" && !f.id.startsWith("~auto:") &&
    (f.context?.parkPaths ?? 0) > 0 ? [{ value: f, bounds: featureBounds(f) }] : []));
  parkSources.set(map, index);
  return index;
}

/** @param input - Stable authored context and source, not a cropped parcel.
 * @param a - Start of the full signed street west/east or south/north.
 * @param b - End of that same street, before taps or page cuts.
 * @param half - Street half width in metres. @param side - Requested exterior bank.
 * @returns True when the same opted-in park faces a real length of the bank.
 * Two adjacent stations avoid reading a clipped corner as a continuous frontage.
 * This only retains an automatically optional walk, never invents a road or a trail.
 */
function hasParkFrontage(input: SurveyInput, a: XZ, b: XZ, half: number, side: -1 | 1) {
  const read = input.contextAt, run = distance(a, b);
  if (!read || run < 16) return false;
  const steps = Math.min(9, Math.ceil(run / 8));
  const yaw = heading(a, b), index = parkIndex(input.map);
  const recent = new Map<string, number>();
  for (let i = 1; i < steps; i++) {
    const at = offset(interpolate(a, b, i / steps), yaw, side * (half + 5), 0);
    const candidates = index(pointBounds(at));
    if (!candidates.length) continue;
    const c = read(at);
    if (c.region !== "russia" || (c.era ?? "modern") !== "modern" || c.urbanDetail === 0 ||
        (c.parkPaths ?? 0) <= 0 || (c.industry ?? 0) >= 0.45 || (c.cultivation ?? 0) >= 0.16 ||
        c.landUse === "industrial" || c.landUse === "service" ||
        (side < 0 ? c.walkLeftDemand : c.walkRightDemand) === 0) continue;
    for (const park of candidates) {
      if (!pointInPolygon(at, park.points)) continue;
      if (recent.get(park.id) === i - 1) return true;
      recent.set(park.id, i);
    }
  }
  return false;
}

/** @param input - Same global context resolver for road, public walk and lot.
 * @param district - Wholly generated modern street family, not a Director stroke.
 * @param run - Full station, before taps or page/LOD cuts.
 * @param east - Positive local grid direction. @param line - Constant row/column.
 * @returns Actual signed walking widths. Choose a programme for the street,
 * not for every fragment. Do not move parcels, poles or physical sockets.
 * A compact settlement can have a shared low-speed lane. In larger blocks,
 * busy blocks already own crossings and formal approaches: preserve
 * both landings there. The quieter side can disappear where a peripheral
 * bank does not need it. Never infer optional sides on an artery. */
export function localWalks(input: SurveyInput, district: District, run: Run,
  east: boolean, line: number): StreetLink["walks"] {
  const { width, a, b } = run;
  const read = input.contextAt;
  if (!read || (width !== 4.8 && width !== 6.4 && width !== 8.8)) return;
  const center = interpolate(a, b, 0.5), c = read(center);
  if (!streetRegion(c) || c.urbanDetail === 0 || (c.urbanRelief ?? 0) > 0) return;
  if (input.protectedLand?.(laneEnvelope(a, b, width / 2, 0.5))) return;
  const yaw = heading(a, b), edge = width / 2;
  // An explicit mixed-region or historical seam takes the old, common fit.
  for (const q of [a, b, offset(center, yaw, -edge, 0), offset(center, yaw, edge, 0)]) {
    const site = read(q);
    if (
      !streetRegion(site) || site.region !== c.region || site.urbanDetail === 0 ||
      (site.urbanRelief ?? 0) > 0
    ) return;
  }
  const key = address(district.zone.id, "footway", east ? "east" : "north", line);
  const pick = (name: string) => dice(input.map.seed, key + name);
  const frontage = (side: number) => {
    const bank = read(offset(center, yaw, side * (edge + 6), 0));
    return 0.52 * (bank.density ?? district.density) + 0.28 * (bank.centrality ?? 0.36) +
      0.2 * (bank.cost ?? 0.5);
  };
  const lhs = frontage(-1), rhs = frontage(1);
  const first = c.walkLeftDemand ?? lhs, second = c.walkRightDemand ?? rhs;
  const favourLeft = first === second ? pick(":bank") < 0.5 : first > second;
  const banks = (wide: number, narrow: number) =>
    favourLeft ? [wide, narrow] as const : [narrow, wide] as const;
  const strong = Math.max(first, second), weak = Math.min(first, second);
  const step = (metres: number) => Math.round(20 * metres) / 20;
  if (width === 8.8) {
    // Keep two complete walks and at least 2.50 m per motor lane. Unlike
    // edge paint, these are signed measured widths, even through junctions.
    const fit = (demand: number | undefined, preferred: boolean) => demand === undefined
      ? preferred ? 1.6 + pick(":avenue") * 0.2 : 1.4
      : 1.4 + demand * 0.25;
    // Outside the busy core, residential drives or unused edges may
    // leave the quiet side with no raised strip. Prefer continuity on
    // the busier side, never omit both pedestrian connections here.
    const outer = distance(center, district.center) > 0.66 * district.radius;
    const smallBank = favourLeft ? rhs : lhs;
    const request = favourLeft ? c.walkRightDemand : c.walkLeftDemand;
    const veto = Math.max(c.centrality ?? 0, Math.min(lhs, rhs)) >= 0.64;
    if (
      outer && !veto &&
      (request === 0 ||
        (request === undefined && (c.density ?? district.density) < 0.7 &&
          smallBank <= 0.57 && pick(":outer-town") < 0.56 &&
          !(c.region === "russia" && hasParkFrontage(input, a, b, edge, favourLeft ? 1 : -1))))
    ) return banks(step(1.55 + 0.4 * strong), 0);
    const left = step(fit(c.walkLeftDemand, favourLeft));
    const right = step(fit(c.walkRightDemand, !favourLeft));
    if (left + right > 3.3) return favourLeft ? [step(3.3 - right), right] : [left, step(3.3 - left)];
    return [left, right];
  }
  if (width === 6.4) {
    // A compact high street still needs a continuous pedestrian spine.
    // The secondary side is optional on lightly occupied frontage.
    const primary = step(1.16 + strong * 0.35);
    const auto = favourLeft ? c.walkRightDemand : c.walkLeftDemand;
    const other = (auto === undefined ? weak > 0.14 + pick(":market") * 0.36 : auto > 0)
      ? step(1.01 + weak * 0.2) : 0;
    return banks(primary, other);
  }
  // At 4.8 m two usable pavements would consume the van envelope. Between
  // private yards, use one surveyed strip or the full shared access lane.
  const forced = c.walkLeftDemand !== undefined || c.walkRightDemand !== undefined;
  if (forced ? strong === 0 : strong < 0.18 + 0.53 * pick(":lane")) return [0, 0];
  return banks(step(1.05 + 0.25 * strong), 0);
}

/** @param input - The same signed settlement/context index used to plan the street.
 * @param surface - Local dry-ground and water survey, before any optional frontage.
 * @param grade - The global Roads postfit lattice, not a new or page-relative height.
 * @param run - A surviving inferred hillside passage, after its receiving mouth is selected.
 * @returns Signed curb-to-outer-walk widths in metres, or the unchanged standard section.
 * Only redistribute space towards the no-steeper bank with consistently higher inferred
 * residential frontage demand on a gentle grade. The other walk keeps its original 1.40 m
 * driveway/court landing. At 8.8 m these
 * widths leave two 2.55 m motor lanes and the normal 0.25 m shoulders. */
export function terraceWalks(input: SurveyInput, surface: Surface,
  grade: NonNullable<StreetGrade>, run: Run): StreetLink["walks"] {
  const { a, b, width } = run;
  const read = input.contextAt;
  const length = distance(a, b);
  if (!read || width !== 8.8 || length < 31 || run.hard || run.use || run.transitOnly ||
      run.overRiver || input.protectedLand?.(laneEnvelope(a, b, width / 2, 0.5))) return;
  const contextAt = read;
  const along = heading(a, b);
  const local = (c: Context) => c.region === "russia" &&
    (c.era ?? "modern") === "modern" && (c.scifi ?? 0) <= 0.65 &&
    c.urbanDetail !== 0 && c.landUse !== "industrial" && c.landUse !== "service" &&
    (c.industry ?? 0) < 0.45 && (c.parkPaths ?? 0) <= 0.1 &&
    c.walkLeftDemand === undefined && c.walkRightDemand === undefined;
  const centre = interpolate(a, b, 0.5);
  if (!local(read(centre)) || !read(centre).urbanRelief ||
      [a, centre, b].some(q => surface.wetDistance(q) < 22 || !local(read(q)))) return;
  // Sample the usable block, not the turning arcs where the terrace meets a
  // different reservation. An outer walk still belongs to its original side.
  const stations = [0.12, 0.29, 0.5, 0.71, 0.88].map(t => interpolate(a, b, t));
  const avg = (v: readonly number[]) => v.reduce((sum, x) => sum + x, 0) / v.length;
  /** @param sign - Signed side of the original centreline. @returns One whole-bank survey.
   * Compare the actual potential walk and signed frontage demand, not a random parcel
   * in a single observer. No extra width is needed where the bank has a non-residential veto. */
  function bank(sign: -1 | 1) {
    const demand: number[] = [], height: number[] = [];
    let cross = 0, climb = 0;
    const edge = (q: XZ, width: number) => offset(q, along, sign * width, 0);
    for (const [index, q] of stations.entries()) {
      const occupation = contextAt(edge(q, 10.4));
      if (!local(occupation) || !local(contextAt(edge(q, 4.4))) || surface.wetDistance(edge(q, 4.4)) < 17)
        return;
      demand.push(0.65 * (occupation.density ?? 0) + 0.24 * (occupation.centrality ?? 0.3) +
        0.11 * (occupation.cost ?? 0.45));
      const y = grade.at(edge(q, 3.65));
      height.push(y);
      // Check the entire widening before moving this curb inward. A narrow
      // steep band must not qualify because a sample missed its inner edge.
      const crossSamples = [2.60, 3.05, 3.65, 4.40];
      for (let n = 1; n < crossSamples.length; n++) {
        const u = crossSamples[n - 1], v = crossSamples[n];
        if (u === undefined || v === undefined) continue;
        cross = Math.max(cross, Math.abs(grade.at(edge(q, v)) - grade.at(edge(q, u))) / (v - u));
      }
      const prior = stations[index - 1], before = height[index - 1];
      if (prior && before !== undefined) climb = Math.max(climb, Math.abs(y - before) / distance(prior, q));
    }
    return { demand, climb, cross, span: Math.max(...height) - Math.min(...height) };
  }
  const left = bank(-1), right = bank(1);
  if (!left || !right || Math.max(left.span, right.span) < 0.15 ||
      Math.max(left.climb, right.climb) > 0.052 || Math.max(left.cross, right.cross) > 0.031) return;
  const first = avg(left.demand), second = avg(right.demand), preferLeft = first > second;
  const preferred = preferLeft ? left : right, spare = preferLeft ? right : left;
  // Three meaningful stations, not a narrow spike or a direction lottery.
  if (Math.abs(first - second) < 0.09 || avg(preferred.demand) < 0.48 ||
      preferred.climb > spare.climb + 0.006 ||
      preferred.demand.filter((a, i) => a - (spare.demand[i] ?? 1) >= 0.075).length < 3)
    return;
  return preferLeft ? [1.8, 1.4] : [1.4, 1.8];
}
