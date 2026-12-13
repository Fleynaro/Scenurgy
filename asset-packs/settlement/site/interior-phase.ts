import type { SiteItem, SitePlacement } from "./model";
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
