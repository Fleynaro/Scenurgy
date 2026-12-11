import {
  meridianManifest,
  linkMeridianCourier,
  bundledTidemarkSource,
} from "@scenurgy/meridian-pack";
import { AssetRegistry } from "@scenurgy/asset-runtime";
import { atlasManifest, bundledKestrelSource, linkAtlasCourier } from "@scenurgy/atlas-pack";
import { canonicalHash } from "@scenurgy/contracts";
import type { Catalog } from "@scenurgy/contracts";
import {
  interiorManifest,
  interiorManifest1_0,
  functionalInteriorManifest,
  linkInteriorChair,
  linkInteriorTable,
} from "@scenurgy/interior-pack";
import { loadWorkerCatalog } from "../../compute/logic/logic-input";
import type { LogicalManifest } from "../../compute/logic/logic-input";

/**
 * Open the worker-local registry from the exact retained catalog. A linked
 * factory is eligible only when its own built-in artifact address matches
 * the verified manifest. Discovery can still expose unlinked operations.
 * @param manifests - Canonical text and expected digests captured by the host.
 * @param expected - Catalog lock supplying meaning for this job's recipe.
 * @param signal - Cancellation fence for artifact lookups and linking.
 * @returns Verified registry with trusted factories for this execution realm.
 */
export async function loadWorkerAssetRegistry(
  manifests: readonly LogicalManifest[],
  expected: string,
  signal: AbortSignal,
): Promise<AssetRegistry> {
  const catalog = await loadWorkerCatalog(manifests, signal);
  signal.throwIfAborted();
  if (catalog.lock !== expected) throw new RangeError("Asset task loaded a different catalog");
  return linkWorkerAssetRegistry(catalog, signal);
}

/**
 * @param catalog - Already artifact-verified metadata in this worker realm.
 * @param signal - Worker lease lifetime.
 * @returns Registry containing only factories for the exact installed pins.
 */
export async function linkWorkerAssetRegistry(
  catalog: Catalog,
  signal: AbortSignal,
): Promise<AssetRegistry> {
  // Binding built-in executable code to a supplied mutable manifest would
  // incorrectly authorize a different package with the same namespace.
  const { namespace } = interiorManifest;
  const pinned = catalog.packPin(namespace);
  // A retained chair may use the original chair-only manifest. Link only
  // its original operation, while the reviewed additive version admits both.
  const authored = [interiorManifest1_0, interiorManifest, functionalInteriorManifest].find(
    (entry) => entry.version === pinned?.version,
  );
  const digest = authored === undefined ? undefined : await canonicalHash(authored);
  signal.throwIfAborted();
  const links =
    pinned !== undefined && pinned.digest === digest
      ? [
          linkInteriorChair(pinned),
          ...(authored !== interiorManifest1_0 ? [linkInteriorTable(pinned)] : []),
        ]
      : [];
  const atlas = catalog.packPin(atlasManifest.namespace);
  if (
    atlas?.version === atlasManifest.version &&
    atlas.digest === (await canonicalHash(atlasManifest))
  )
    links.push(linkAtlasCourier(atlas, bundledKestrelSource));
  signal.throwIfAborted();
  const meridian = catalog.packPin(meridianManifest.namespace);
  if (
    meridian?.version === meridianManifest.version &&
    meridian.digest === (await canonicalHash(meridianManifest))
  )
    links.push(linkMeridianCourier(meridian, bundledTidemarkSource));
  signal.throwIfAborted();
  const starWars = catalog.packPin("star-wars");
  if (starWars) {
    // Older locks can still rematerialize their assets without loading cruiser geometry.
    const { starWarsManifest, linkArclight } = await import("@scenurgy/star-wars-pack");
    if (
      starWars.version === starWarsManifest.version &&
      starWars.digest === (await canonicalHash(starWarsManifest))
    )
      links.push(linkArclight(starWars));
    signal.throwIfAborted();
  }
  return new AssetRegistry(catalog, links);
}
