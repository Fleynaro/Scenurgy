import { rigidExterior } from "./fabrication";
import { stockSeed } from "./stream";
import type { SiteStockRegistry } from "./stock";
import type { SiteItem } from "../../site/model";

/** @param stock - Independently linked implementation registry.
 * @param item - Complete oriented parcel, never an anonymous render proxy.
 * @param seed - Immutable site seed.
 * @returns A stable prototype draw for repeatable physical exteriors only.
 * Ten variants per (provider, style, width, depth, storey count) preserve
 * independent architecture and finish controls without fabricating another
 * identical triangle stream for every address during authoring. Geometry and
 * indexed readback derive the very same draw from the original owner.
 * Nothing changes the owner seed of custom supports or other providers. */
export function rigidVariant(
  stock: SiteStockRegistry,
  item: SiteItem,
  seed: number,
): number | undefined {
  const recipe = stock.form(item.form);
  if (!recipe || item.pavedEntry !== undefined || !rigidExterior(recipe)) return;
  const number = stockSeed(item.id, seed) % 10;
  return stockSeed([recipe.provider, "exterior", number].join(":"), seed);
}
