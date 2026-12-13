import type { SpatialBudget } from "@scenurgy/spatial-solver";
import { frontageStation } from "../builders/site/frontage";
import type { SiteStockRegistry } from "../builders/site/stock";
import { requiredAccessTurn } from "./contact";
import { nativeFloorBearing } from "./floor-bearing";
import { interiorFloors } from "./interiors";
import type { SiteRequest } from "./model";
import { mayPaveBeyondPaint } from "./roads";
import { type Paint, requiresCover } from "./terrain";

const turns = [0, 1, 2, 3] as const;

/** Fail the fixed supplier tuple early when its actual support cannot exist.
 * This is a necessary proof only. It never selects stock, approves a floor
 * or replaces the final independent verifier. A different offer can still
 * use the same local pose and otherwise identical requirements.
 * @param request - One fully resolved fresh site tuple.
 * @param paint - Checked hard fields, not a sample from a speculative variant.
 * @param stock - Exact installed support authority.
 * @param budget - Existing solve allowance; every measured face is still charged. */
export function requireHardDetachedBearing(
  request: SiteRequest,
  paint: readonly Paint[],
  stock: SiteStockRegistry,
  budget: SpatialBudget,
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
  for (const owner of request.items) {
    budget.spend();
    if (!dependents.has(owner.id)) continue;
    // A nested body's actual frontage belongs to another local support
    // frame. An unpinned parcel has position alternatives, not proof of absence.
    if (owner.bay || !owner.pin) continue;
    if (!owner.entrance) {
      closed.add(owner.id);
      continue;
    }
    const pin = owner.pin;
    const facing = requiredAccessTurn(owner);
    if (
      (facing === undefined ? turns : [facing]).every((turn) => {
        budget.spend();
        const i = frontageStation(pin, owner.depth, turn, request.size);
        const sample = paint[i];
        if (i < 0) return true;
        if (!sample) return false;
        if (sample.road === 0 || (sample.exclude ?? 0) > 0 || requiresCover(sample)) return true;
        if ((sample.road ?? 0) > 0) return false;
        mayExpand ??= mayPaveBeyondPaint(request, budget);
        return !mayExpand;
      })
    )
      closed.add(owner.id);
  }
  if (closed.size) {
    // The exact detached constructor is read once across both native LODs,
    // before enumerating unrelated placements. Neither sparse paint nor one
    // promising direction may authorize this shortcut. Let the ordinary
    // reader classify explicit lack of support and absent native membership.
    interiorFloors(request, stock, budget, { hardDetached: closed });
  }
}
