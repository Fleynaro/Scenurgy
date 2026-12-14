import { AssetRegistry } from "@scenurgy/asset-runtime";
import type { AssetProviderPack, InstalledProvider } from "@scenurgy/asset-sdk";
import { canonicalHash } from "@scenurgy/contracts";
import type { Catalog } from "@scenurgy/contracts";
import { loadWorkerCatalog } from "./worker-catalog";
import type { WorkerManifest } from "./worker-catalog";

/**
 * Open the worker-local registry from the exact retained catalog. A linked
 * factory is eligible only when its own built-in artifact address matches
 * the verified manifest. Discovery can still expose unlinked operations.
 * @param manifests - Canonical text and expected digests captured by the host.
 * @param expected - Catalog lock supplying meaning for this job's recipe.
 * @param signal - Cancellation fence for artifact lookups and linking.
 * @param supplied - Optional trusted composition for a host outside the bundled worker.
 * @returns Verified registry with trusted factories for this execution realm.
 */
export async function loadWorkerAssetRegistry(
  manifests: readonly WorkerManifest[],
  expected: string,
  signal: AbortSignal,
  supplied?: readonly AssetProviderPack[],
): Promise<AssetRegistry> {
  const catalog = await loadWorkerCatalog(manifests, signal);
  signal.throwIfAborted();
  if (catalog.lock !== expected) throw new RangeError("Asset task loaded a different catalog");
  return linkWorkerAssetRegistry(catalog, signal, supplied);
}

/**
 * @param catalog - Already artifact-verified metadata in this worker realm.
 * @param signal - Worker lease lifetime.
 * @param supplied - Trusted local pack modules. Omitted for the standard player build.
 * @returns Registry containing only factories for the exact installed pins.
 */
export async function linkWorkerAssetRegistry(
  catalog: Catalog,
  signal: AbortSignal,
  supplied?: readonly AssetProviderPack[],
): Promise<AssetRegistry> {
  signal.throwIfAborted();
  let packs = supplied;
  if (packs === undefined) {
    const { installation } = await import("../installed-packs");
    signal.throwIfAborted();
    packs = await installation.assets();
  }
  const links: InstalledProvider[] = [];
  const linked = new Set<string>();
  for (const pack of packs) {
    for (const edition of [pack.current, ...(pack.families ?? []), ...(pack.retained ?? [])]) {
      signal.throwIfAborted();
      const manifest = edition.manifest,
        pin = catalog.packPin(manifest.namespace);
      if (
        !pin ||
        pin.version !== manifest.version ||
        pin.digest !== (await canonicalHash(manifest))
      )
        continue;
      signal.throwIfAborted();
      if (linked.has(pin.namespace)) throw RangeError("Duplicate executable pack edition");
      linked.add(pin.namespace);
      // Heavy geometry modules may load only after their exact edition is selected.
      // A cancelled task loses its installation lease even if the import succeeded.
      const operations = await edition.link(pin);
      signal.throwIfAborted();
      for (const operation of operations) {
        if (
          operation.pin.namespace !== pin.namespace ||
          operation.pin.version !== pin.version ||
          operation.pin.digest !== pin.digest ||
          !manifest.symbols.some((s) => s.kind === "provider" && s.id === operation.id)
        )
          throw RangeError("Executable provider outside its pinned edition");
        links.push(operation);
      }
    }
  }
  signal.throwIfAborted();
  return new AssetRegistry(catalog, links);
}
