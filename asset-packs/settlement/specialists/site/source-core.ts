import { freezeData, type Catalog, type PackPin } from "@scenurgy/contracts";

/** A compiled edition of the existing core, not an extra package or an input option.
 * Its contract is covered by the core manifest digest before any World opens. */
export const retainedSourceSiteCore = freezeData({
  namespace: "site",
  version: "1.5.0",
  sourceRouting: "typed-birth-retained-append/v1",
} as const);
/** Same core ABI and namespace, with the ordinary fixed-count proof admitted
 * at birth. Preserve the deployed direct-only capability at its original pin. */
export const countedRetainedSourceSiteCore = freezeData({
  ...retainedSourceSiteCore,
  version: "1.6.0",
} as const);
/** Adds one directly authorized local signed frontage at birth, never a
 * remote continuation or permission to mutate the signed graph later. */
export const signedRetainedSourceSiteCore = freezeData({
  ...countedRetainedSourceSiteCore,
  version: "1.7.0",
} as const);
/** Direct disjoint local signed groups keep one shared native proof and one
 * original command. No change to overlapping or successor scope authority. */
export const disjointSignedRetainedSourceSiteCore = freezeData({
  ...signedRetainedSourceSiteCore,
  version: "1.8.0",
} as const);
const compiledCores = [
  retainedSourceSiteCore,
  countedRetainedSourceSiteCore,
  signedRetainedSourceSiteCore,
  disjointSignedRetainedSourceSiteCore,
] as const;
export type RetainedSourceCoreDeclaration = (typeof compiledCores)[number];
const editions = new WeakMap<Catalog, RetainedSourceCoreDeclaration>();

/** @param value - Compiled linkage, not something a recipe or command can establish. */
export const isRetainedSourceCore = (value: unknown): value is RetainedSourceCoreDeclaration =>
  compiledCores.some((edition) => value === edition);

/** @param catalog - Exact linked Site metadata. @param pin - Verified compiled foundation pin.
 * @param edition - Same sealed linkage used to construct the installed foundation.
 * A namesake catalogue version from a standalone reader cannot select this writer. */
export function linkRetainedSourceCore(
  catalog: Catalog,
  pin: PackPin,
  edition: RetainedSourceCoreDeclaration,
) {
  const installed = catalog.packPin(retainedSourceSiteCore.namespace);
  if (
    !installed ||
    installed.digest !== pin.digest ||
    installed.version !== pin.version ||
    !isRetainedSourceCore(edition) ||
    !pin.version.startsWith(edition.version + "-")
  )
    throw Error("Unlinked retained source core");
  editions.set(catalog, edition);
}

/** @param catalog - Immutable host/worker linkage. @returns Whether this compiled reader was linked. */
export const hasRetainedSourceCore = (catalog: Catalog) => editions.has(catalog);

/** @param catalog - Immutable linked core. @returns Whether it replays a fixed direct roster. */
export const hasCountedRetainedSourceCore = (catalog: Catalog) => {
  const core = editions.get(catalog);
  return (
    core === countedRetainedSourceSiteCore ||
    core === signedRetainedSourceSiteCore ||
    core === disjointSignedRetainedSourceSiteCore
  );
};

/** @param catalog - Exact compiled core. @returns Its narrow signed birth eligibility. */
export const hasSignedRetainedSourceCore = (catalog: Catalog) => {
  const core = editions.get(catalog);
  return core === signedRetainedSourceSiteCore || core === disjointSignedRetainedSourceSiteCore;
};

/** @param catalog - Exact compiled core. @returns Whether it accepts several direct disjoint domains. */
export const hasDisjointSignedRetainedSourceCore = (catalog: Catalog) =>
  editions.get(catalog) === disjointSignedRetainedSourceSiteCore;
