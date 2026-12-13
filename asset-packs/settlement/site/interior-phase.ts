import type { SiteItem, SitePlacement } from "./model";
import type { SiteBounds } from "../builders/site/stream";
import type { Floor } from "./interiors";
import type { SiteStockRegistry } from "../builders/site/stock";
import { nativeFloorBearing } from "./floor-bearing";

/** No user-authored offsets. The registered grant selects one bounded
 * second sampling phase with a known rotation and a fixed metric scale. */
export const quarterInset = "quarter-inset/v1";
export const phaseFraction = 0.25;

/** @param item - An actual role with support derived from directed service.
 * @param stock - Exact installation for this request and restore.
 * @returns Whether one more local trial is authorized. A hard centre,
 * socket, opposing use port or entrance has its own independent placement
 * contract. Never acquire extra space from one of those by reinterpretation. */
export function admitsInset(item: SiteItem, stock: SiteStockRegistry | undefined) {
  const bay = item.bay;
  if (
    !stock ||
    !bay ||
    item.pin ||
    item.joint ||
    item.socket ||
    item.entrance ||
    item.support !== "land"
  )
    return false;
  const rule = stock.policy.contacts.find(
    (c) => c.parent === bay.parent && c.dependency === bay.dependency,
  )?.interior;
  return (
    rule?.sampling === quarterInset &&
    rule.bearing === nativeFloorBearing &&
    !rule.scope &&
    !rule.coverage
  );
}

const fixedCentre = [false] as const;
const fixedInset = [true] as const;
const alternatives = [false, true] as const;
const none = [] as const;

/** @param item - Resolved role, before a station is chosen.
 * @param stock - Trusted service policy. @param retained - Prior binding.
 * @returns Whole stations first. Never resample an existing body, even
 * when a larger clear rectangle has become available around it. */
export function interiorPhases(item: SiteItem, stock: SiteStockRegistry, retained?: SitePlacement) {
  if (retained && !("interiorInset" in retained)) return fixedCentre;
  const allowed = admitsInset(item, stock);
  if (retained) return allowed && retained.interiorInset === true ? fixedInset : none;
  return allowed ? alternatives : fixedCentre;
}

/** Necessary lateral support only, never a successful placement. A native
 * rectangular plate and both LODs of this body's envelope are already
 * measured for the exact supplier tuple. Neither depends on the eventual
 * world origin. Skip every unknown, offset plate or moving parent.
 *
 * @param owner - Exact owner of this role's approved bay.
 * @param floor - Their common near/far service plate, after the wall margin.
 * @param bounds - Both-detail envelope as used by fitsInterior.
 * @param pitch - Survey pitch in metres.
 * @returns False only if even an unbounded station row has no possible
 * lateral support. Ignore depth, turns required by the Director, other
 * occupants, terrain and obstacles: those can only restrict the row. */
export function mayReachBank(
  owner: SiteItem | undefined,
  floor: Floor | undefined,
  bounds: SiteBounds | undefined,
  pitch: number,
) {
  if (
    !owner ||
    owner.bay ||
    owner.joint ||
    owner.socket ||
    owner.support !== "land" ||
    !floor ||
    floor.local ||
    !bounds ||
    ![pitch, floor.x, floor.z, floor.headroom, floor.aisle].every(
      (v) => Number.isFinite(v) && v > 0,
    ) ||
    !Number.isFinite(floor.y)
  )
    return true;
  const { min, max } = bounds;
  for (const axis of [0, 1, 2] as const)
    if (!Number.isFinite(min[axis]) || !Number.isFinite(max[axis]) || min[axis] > max[axis])
      return true;
  // Owner and body anchors are whole survey cells. Translation cancels;
  // a quarter turn only permutes the two axes and their signs. In the
  // body's own +Z convention the additional phase is always *behind*
  // the body, so it affects the transverse axis only when facing across
  // the room. The other two facings reflect both bounds AND the offset;
  // reflecting swaps the identical banks and preserves integer centres.
  const gap = floor.aisle / 2,
    radius = floor.x;
  // Widen rather than round inward. Signed zeros, decimal widths and the
  // different addition orders in the eventual world pose must not turn
  // a mathematically tangent edge into a negative certificate.
  const tolerance = 1e-7 * Math.max(1, pitch, Math.abs(radius), Math.abs(gap));
  function reaches(low: number, high: number, setback: number) {
    const contains = (a: number, b: number) =>
      Math.ceil((a - tolerance) / pitch + setback) <= Math.floor((b + tolerance) / pitch + setback);
    return contains(gap - low, radius - high) || contains(-radius - low, -gap - high);
  }
  return (
    reaches(min[0], max[0], 0) ||
    reaches(min[2], max[2], 0) ||
    reaches(min[2], max[2], phaseFraction)
  );
}
