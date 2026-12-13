import type { SpatialBudget } from "@scenurgy/spatial-solver";
import { frontageStation } from "../builders/site/frontage";
import type { SiteStockRegistry } from "../builders/site/stock";
import { admitsCentre } from "./centres";
import { requiredAccessTurn } from "./contact";
import type { stationDomains } from "./domains";
import { nativeFloorBearing } from "./floor-bearing";
import { interiorFloors } from "./interiors";
import type { SiteItem, SiteRequest } from "./model";
import { mayPaveBeyondPaint } from "./roads";
import { type Paint, requiresCover } from "./terrain";

const turns = [0, 1, 2, 3] as const;
type Domains = NonNullable<ReturnType<typeof stationDomains>>;

/** @param sorted - Already validated physical footprint mask. @param cell - Candidate centre.
 * @returns Whether the footprint could contain this cell. A positive lookup says nothing
 * about the rest of the footprint or about its future dry road. */
function covers(sorted: readonly number[], cell: number) {
  let lo = 0,
    hi = sorted.length;
  while (lo < hi) {
    const mid = (lo + hi) >>> 1;
    if ((sorted[mid] ?? Infinity) < cell) lo = mid + 1;
    else hi = mid;
  }
  return sorted[lo] === cell;
}

/** Fail the fixed supplier tuple early when its actual support cannot exist.
 * This is a necessary proof only. It never selects stock, approves a floor
 * or replaces the final independent verifier. A different offer can still
 * use the same local pose and otherwise identical requirements.
 * @param request - One fully resolved fresh site tuple.
 * @param paint - Checked hard fields, not a sample from a speculative variant.
 * @param stock - Exact installed support authority.
 * @param budget - Existing solve allowance; every measured face is still charged.
 * @param domains - Conservative propagated raw centre domain for each role.
 * @param limit - Small optional discovery share; exhausting it proves nothing. */
export function requireHardDetachedBearing(
  request: SiteRequest,
  paint: readonly Paint[],
  stock: SiteStockRegistry,
  budget: SpatialBudget,
  domains: Domains,
  limit: number,
) {
  const contacts = stock.policy.contacts.filter((c) => c.interior?.bearing === nativeFloorBearing);
  if (!contacts.length) return;
  const dependents = new Set<string>();
  for (const { bay } of request.items) {
    budget.spend();
    if (bay && contacts.some((c) => c.parent === bay.parent && c.dependency === bay.dependency))
      dependents.add(bay.owner);
  }
  if (!dependents.size) return;
  const closed = new Set<string>();
  let mayExpand: boolean | undefined;
  let scan = limit;
  function spend() {
    if (scan < 1) return false;
    scan--;
    budget.spend();
    return true;
  }
  // Bound the optional debit before borrowing the original paving classifier.
  // The pinned path still has precisely its old allowance and primitive.
  const pavingWork =
    1 +
    request.links.length +
    request.items.length +
    (request.features?.length ?? 0) +
    request.samples.length;
  function canFront(i: number, optional: boolean) {
    if (i < 0) return false;
    const sample = paint[i];
    if (!sample) return true;
    if (sample.road === 0 || (sample.exclude ?? 0) > 0 || requiresCover(sample)) return false;
    if ((sample.road ?? 0) > 0) return true;
    if (mayExpand === undefined) {
      if (optional) {
        if (pavingWork > scan) return true;
        scan -= pavingWork;
      }
      mayExpand = mayPaveBeyondPaint(request, budget);
    }
    return mayExpand;
  }
  /** An unpinned room's observed phase can still change within its original domain.
   * Refuse to prune on one plausible frontage, on incomplete scan, or on an empty
   * centre mask (its geometric contradiction belongs to ordinary placement). */
  function detachedDomain(owner: SiteItem, headings: readonly (typeof turns)[number][]) {
    if (!owner.entrance) return false;
    const bound = domains.get(owner.id);
    if (!bound) return false;
    const [x0, z0, x1, z1] = bound;
    let any = false;
    for (let z = z0; z <= z1; z++)
      for (let x = x0; x <= x1; x++) {
        if (!spend()) return false;
        const centre = z * request.size + x;
        if (
          !admitsCentre(owner.centreMask, centre) ||
          (owner.allowedCells && !covers(owner.allowedCells, centre))
        )
          continue;
        any = true;
        for (const turn of headings) {
          if (!spend() || canFront(frontageStation([x, z], owner.depth, turn, request.size), true))
            return false;
        }
      }
    return any;
  }
  for (const owner of request.items) {
    budget.spend();
    if (!dependents.has(owner.id) || owner.bay) continue;
    const facing = requiredAccessTurn(owner);
    const headings = facing === undefined ? turns : [facing];
    const pin = owner.pin;
    if (!pin) {
      if (detachedDomain(owner, headings)) closed.add(owner.id);
      continue;
    }
    if (
      !owner.entrance ||
      headings.every((turn) => {
        budget.spend();
        return !canFront(frontageStation(pin, owner.depth, turn, request.size), false);
      })
    )
      closed.add(owner.id);
  }
  if (closed.size) {
    // Read the actual detached constructor in both native tiers once, before
    // trying unrelated terrain or placements. The regular candidate verifier
    // will independently check the true delivered phase if a plan is found.
    interiorFloors(request, stock, budget, { hardDetached: closed });
  }
}
