import type { AssetConstruction } from "@scenurgy/asset-sdk";
import { compileBuilding } from "../construction";
import { substances } from "./materials";
import type { Apartment } from "./parameters";
import { survey } from "./survey";

/** @param p - Checked recipe. @param variation - Feature-local root seed.
 * @param signal - Optional cancellation between floors or surveys.
 * @returns A single stable hierarchy, contact set and port inventory for all LODs.
 * Only the reference survey supplies contacts. The two cheaper schedules contribute
 * measured costs, coverage and the union of bounds, never GPU buffers. */
export function construction(
  p: Apartment,
  variation: number,
  signal?: AbortSignal,
): AssetConstruction {
  return compileBuilding("ApartmentBuilding", p, substances(p), (level) =>
    survey(p, variation, level, 0, signal),
  );
}
