import { venueProviders } from "./venues";
import { industrialSiteProviders } from "./industry";
import { regionalProviders } from "./regional";
export { panelDoors, regionalSkyline } from "./regional";
import { periodLightProviders } from "./period-lights";
import { ruralProviders } from "./rural";
import type { Provider, Resolve } from "../contracts";
import { masonryProviders } from "./masonry";
export { masonryAccess, masonryRecipe } from "./masonry";
import { timberProviders } from "./timber";
export { ruralAccess, ruralRecipe } from "./rural";
export { timberRecipe, timberAccess } from "./timber";
import { buildingProviders } from "./buildings";
import { createVegetationProviders, vegetationProviders } from "./vegetation";
import { furnishingProviders } from "./furnishings";
import { registry } from "./registry";
import { templateCache } from "./cache";
import { rejection } from "./assets";

/** @param plants - Static catalog or the current resolver's native plant offers.
 * @returns The same registrations in the same order, not constructed meshes. */
function exteriorStock(plants: readonly Provider[]): readonly Provider[] {
  return [
    ...buildingProviders,
    ...regionalProviders,
    ...industrialSiteProviders,
    ...venueProviders,
    ...timberProviders,
    ...masonryProviders,
    ...ruralProviders,
    ...periodLightProviders,
    ...plants,
    ...furnishingProviders,
  ];
}

/** Registrations only. Importing this module does not build a single mesh. */
export const exteriorProviders = exteriorStock(vegetationProviders);

/**
 * @param providers - Additional trusted offers; identity collisions are errors.
 * @param options - An isolated catalog may replace stock. Only exterior planning
 * enforces period declarations; inspection of an arbitrary object is not a
 * request to build it on protected land.
 * @returns A per-job resolver. Never reuse it after transferring the page's buffers.
 * Native foliage is cohort-based: equal physical inputs share one template despite
 * different occurrence IDs. Never cache third-party, route or level payloads this way.
 */
export function createResolver(
  providers: readonly Provider[] = [],
  options: { includeDefaults?: boolean; domain?: "exterior" } = {},
): Resolve {
  const defaults = options.includeDefaults !== false;
  const resolve = registry(
    defaults ? [...exteriorStock(createVegetationProviders()), ...providers] : providers,
    options.domain,
  );
  const foreign = new Set(providers.flatMap((provider) => provider.classes));
  const cache = templateCache();
  return async (r) => {
    if (r.signal?.aborted) return rejection(r, "cancelled", "Cancelled before resolution");
    if ([r.maxWidth, r.maxDepth].some((x) => x !== undefined && (!Number.isFinite(x) || x <= 0)))
      return rejection(r, "invalid", "Footprint limits must be finite and positive");
    for (const key of ["lod", "cutaway", "detail"])
      if (Object.hasOwn(r.params ?? {}, key))
        return rejection(r, "unsupported", "Representation is not an object control: " + key);
    if (!defaults || foreign.has(r.classId) || r.route) return resolve(r);
    const key = JSON.stringify([
      r.seed,
      r.classId,
      r.providerId,
      r.params,
      r.context,
      r.maxWidth,
      r.maxDepth,
      r.lod,
      r.reserveLods,
      r.streetside,
      r.streetDistrict,
      r.streetCrossingMirror,
      r.frontage,
      ...(r.sheetCourses ? [true] : []),
    ]);
    return cache(key, r, resolve);
  };
}

export { assetResult } from "./assets";
export type { Provider, ResolveRequest } from "../contracts";
