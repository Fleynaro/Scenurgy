import { interiorProviders } from "../interiors/providers";
import { indoorLimits } from "../interiors/geometry";
import type { Provider } from "../contracts";
import { exteriorProviders } from "./index";

export { indoorLimits };

type Offer = Pick<Provider, "id" | "classes">;

/** @param stock - Actual resolver registrations. @returns Data-only, sorted capabilities.
 * A prompt can reason about class intent without copying builder implementations or running them. */
function catalog(stock: readonly Provider[]): readonly Offer[] {
  return stock
    .map(({ id, classes }) => ({ id, classes: [...classes].sort() }))
    .sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
}

/** Both categories are installed by page generation. These groups describe purpose,
 * not access rights or guaranteed fit; route nodes require vector strokes instead. */
export const authoringStock = {
  exterior: catalog(exteriorProviders),
  interior: catalog(interiorProviders),
};
