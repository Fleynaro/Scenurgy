import { AssetRegistry } from "@scenurgy/asset-runtime";
import { canonicalHash } from "@scenurgy/contracts";
import { interiorManifest, linkInteriorChair } from "@scenurgy/interior-pack";
import { loadWorkerCatalog } from "./logic-input";
import type { LogicalManifest } from "./logic-input";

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
  // Binding built-in executable code to a supplied mutable manifest would
  // incorrectly authorize a different package with the same namespace.
  const { namespace, version } = interiorManifest;
  const digest = await canonicalHash(interiorManifest);
  signal.throwIfAborted();
  const pinned = catalog.packPin(namespace);
  const links =
    pinned?.digest === digest && pinned.version === version
      ? [linkInteriorChair({ namespace, version, digest })]
      : [];
  return new AssetRegistry(catalog, links);
}
