import type { SiteStockRecipe } from "../builders/site/stock";
import type { SiteItem, SiteStyle } from "./model";

/** Installation-owned contracts for stock whose real-world dimensions must not
 * change when the director chooses a different survey resolution. */
export interface SiteParcel {
  /** Minimum graded width on local X in metres, including required side clearances. */
  readonly widthM: number;
  /** Minimum graded depth on local Z in metres. Local +Z faces the assigned approach. */
  readonly depthM: number;
  /** Some implementations need multiple levels. Absence preserves a one-storey minimum. */
  readonly minFloors?: number;
  /** Soft aesthetic centre for autonomous selection. It never makes a hard constraint optional. */
  readonly affinity?: Pick<SiteStyle, "period" | "richness">;
}

/** @param parcel - Optional physical descriptor from an installed stock package.
 * @param floors - The stock's default storey count must itself be constructible.
 * @returns Whether the descriptor is meaningful within the 48 × 10 m survey limit. */
export function validParcel(parcel: SiteParcel | undefined | null, floors: number): boolean {
  if (parcel === undefined) return true;
  if (!parcel || typeof parcel !== "object") return false;
  const { widthM, depthM, minFloors = 1, affinity } = parcel;
  return (
    [widthM, depthM].every((n) => Number.isFinite(n) && n > 0 && n <= 480) &&
    Number.isSafeInteger(minFloors) &&
    minFloors >= 1 &&
    minFloors <= floors &&
    (affinity === undefined ||
      (!Object.is(affinity, null) &&
        [affinity.period, affinity.richness].every((n) => Number.isFinite(n) && n >= 0 && n <= 1)))
  );
}

/** @param recipe - Metric clearances and any independent minimum spans in cells.
 * @param step - Positive admitted survey pitch, in metres.
 * @returns The narrowest odd reservation covering the declared metric dimensions.
 * An integer-centred owner needs a middle station plus a pair for each outward
 * step. Comparing against the reconstructed span avoids rounding 3 * 1.1 / 1.1
 * up to a fifth cell, while never accepting a physically short reservation. */
export function parcelCells(recipe: SiteStockRecipe, step: number) {
  const { width, depth, parcel } = recipe;
  if (!parcel) return { width, depth };
  const span = (metres: number, minimum: number) => {
    const cells = Math.max(minimum, 2 * Math.floor((metres / step - 1) / 2) + 1);
    return cells * step < metres ? cells + 2 : cells;
  };
  return { width: span(parcel.widthM, width), depth: span(parcel.depthM, depth) };
}

/** @param recipe - Verified local implementation. @param item - Worker or journal projection.
 * @param step - Admitted survey pitch. @returns Whether all physical preconditions survived
 * projection. The geometric verifier still measures both LODs, overhangs and neighbours. */
export function matchesParcel(recipe: SiteStockRecipe, item: SiteItem, step: number): boolean {
  const cells = parcelCells(recipe, step);
  return (
    item.width === cells.width &&
    item.depth === cells.depth &&
    item.floors >= (recipe.parcel?.minFloors ?? 1) &&
    item.floors <= recipe.maxFloors &&
    recipe.water === (item.support === "water") &&
    (!recipe.entrance || item.entrance)
  );
}

/** @param recipe - Offer already known to satisfy the role and all requested uses.
 * @param style - Role-local override, otherwise inherited survey context.
 * @param order - Stable registration index for packages without a style preference.
 * @returns Squared distance in the two normalized axes. A neutral supplier stays
 * available after all scored alternatives (distance at most two), in its former order.
 * Hard pins, storeys, space, independent geometry checks and budgets still dominate. */
export function parcelCost(recipe: SiteStockRecipe, style: SiteStyle, order: number): number {
  const target = recipe.parcel?.affinity;
  return target
    ? (style.period - target.period) ** 2 + (style.richness - target.richness) ** 2
    : 3 + order;
}
