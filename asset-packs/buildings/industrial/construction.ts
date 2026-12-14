import type { AssetConstruction } from "@scenurgy/asset-sdk";
import { compileBuilding } from "../construction";
import { substances } from "./materials";
import type { Industrial } from "./parameters";
import { roofContacts } from "./roof/contact";
import { survey } from "./survey";

/** @param p - Checked recipe. @param variation - Feature-local root seed.
 * @param signal - Optional cancellation between floors or surveys.
 * @returns A single stable hierarchy, contact set and port inventory for all LODs.
 * Only the reference survey supplies contacts. The two cheaper schedules contribute
 * measured costs, coverage and the union of bounds, never GPU buffers. */
export function construction(
  p: Industrial,
  variation: number,
  signal?: AbortSignal,
): AssetConstruction {
  // A gate always has a clear central pedestrian route, including the
  // narrower door used when no vehicle entrances are requested.
  return compileBuilding("IndustrialBuilding", { ...p, doorWidth: 1.5 }, substances(p), (level) => {
    const stock = survey(p, variation, level, 0, signal);
    // Add roof contacts once on preparation. Retained recipes keep their sealed
    // table and all build calls bypass this compiler, even during a LOD swap.
    return level ? stock : { ...stock, bearings: [...stock.bearings, ...roofContacts(stock.d)] };
  });
}
