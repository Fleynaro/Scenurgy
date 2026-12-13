import { freezeData, type Catalog, type PackPin } from "@scenurgy/contracts";

/** A compiled edition of the existing core, not an extra package or an input option.
 * Its contract is covered by the core manifest digest before any World opens. */
export const retainedSourceSiteCore = freezeData({
  namespace: "site",
  version: "1.5.0",
  sourceRouting: "typed-birth-retained-append/v1",
} as const);
const editions = new WeakSet<Catalog>();

/** @param catalog - Exact linked Site metadata. @param pin - Verified compiled foundation pin.
 * A namesake catalogue version from a standalone reader cannot select this writer. */
export function linkRetainedSourceCore(catalog: Catalog, pin: PackPin) {
  const installed = catalog.packPin(retainedSourceSiteCore.namespace);
  if (
    !installed ||
    installed.digest !== pin.digest ||
    installed.version !== pin.version ||
    !pin.version.startsWith(retainedSourceSiteCore.version + "-")
  )
    throw Error("Unlinked retained source core");
  editions.add(catalog);
}

/** @param catalog - Immutable host/worker linkage. @returns Whether this compiled reader was linked. */
export const hasRetainedSourceCore = (catalog: Catalog) => editions.has(catalog);
