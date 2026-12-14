import { canonicalHash } from "@scenurgy/contracts";
import type { PackPin } from "@scenurgy/contracts";
import type { LinkedSemantics } from "@scenurgy/generation/planning";
import { installation } from "../../composition/installed-packs";
import type { AssetProviderPack } from "@scenurgy/asset-sdk";
import {
  floorContext,
  extendFurnishing,
  forFloorLock,
  installedFurnishing,
} from "@scenurgy/interior-pack/specialists";
import type { FloorCatalog, FloorManifest } from "@scenurgy/interior-pack/specialists";

/** @param a - Independently reproduced manifest pin. @param b - Required artifact pin.
 * @returns True only when the complete versioned identities agree. */
const matches = (a: PackPin, b: PackPin) =>
  a.namespace === b.namespace && a.version === b.version && a.digest === b.digest;

/** @param pin - Trusted manifest name and version.
 * @returns A collision-free lookup key even before manifest validation. */
const release = ({ namespace, version }: Pick<PackPin, "namespace" | "version">) =>
  JSON.stringify([namespace, version]);

/** @param pin - Exact dependency or independently hashed manifest.
 * @returns Its full, unambiguous dependency graph key. */
const address = (pin: PackPin) => JSON.stringify([pin.namespace, pin.version, pin.digest]);

/** @param base - The exact active stock interface, not a name-compatible edition.
 * @param editions - Trusted executable manifests, including retained intermediates.
 * @param pinFor - Memoized artifact hash shared with the forward dependency check.
 * @returns Manifests with a proven dependency path to the active floor. Retained
 * manifests are useful graph edges but cannot become current roots by themselves. */
async function reachableFloor(
  base: PackPin,
  editions: readonly FloorManifest[],
  pinFor: (manifest: FloorManifest) => Promise<PackPin>,
) {
  const dependents = new Map<string, FloorManifest[]>();
  const referenced = new Set<string>();
  for (const manifest of editions)
    for (const pin of manifest.dependencies) {
      referenced.add(release(pin));
      const key = address(pin);
      const list = dependents.get(key);
      if (list) list.push(manifest);
      else dependents.set(key, [manifest]);
    }
  const reached = new Set<FloorManifest>();
  const pending = [base];
  for (const pin of pending) {
    for (const manifest of dependents.get(address(pin)) ?? []) {
      if (reached.has(manifest)) continue;
      reached.add(manifest);
      // A child only gets a match after the parent bytes reproduce its full
      // dependency pin. Leaves cannot connect another node: avoid hashing
      // unused retained artifacts, and hash selected leaves in the forward pass.
      if (referenced.has(release(manifest))) pending.push(await pinFor(manifest));
    }
  }
  return reached;
}

/** @param packs - Trusted build-time registrations, including retained dependency artifacts.
 * @param semantics - Trusted declarative programs and measured predicates, at their own exact pins.
 * @returns The ordinary stock installation extended by current modules targeting its exact public interface.
 * All transitive dependencies must have matching executable edition data in the same installation. */
export async function installPlayerFloor(
  packs: readonly AssetProviderPack[],
  semantics: readonly LinkedSemantics[] = [],
): Promise<FloorCatalog> {
  const base = await installedFurnishing();
  const current = packs.flatMap((pack) =>
    [pack.current, ...(pack.families ?? [])].map((edition) => edition.manifest),
  );
  const manifests = [
    ...current,
    ...packs.flatMap((pack) => (pack.retained ?? []).map((edition) => edition.manifest)),
  ];
  const hashes = new Map<FloorManifest, Promise<PackPin>>();
  /** @param manifest - Trusted local artifact declaration.
   * @returns The same exact digest promise for either graph direction. */
  const pinFor = (manifest: FloorManifest) => {
    const cached = hashes.get(manifest);
    if (cached) return cached;
    const { namespace, version } = manifest;
    const pending = canonicalHash(manifest).then((digest) => ({ namespace, version, digest }));
    hashes.set(manifest, pending);
    return pending;
  };
  const reached = await reachableFloor(base.pin, manifests, pinFor);
  const roots = current.filter((manifest) => reached.has(manifest));
  if (!roots.length) return semantics.length ? extendFurnishing([], semantics) : base;
  if (new Set(roots.map((manifest) => manifest.namespace)).size !== roots.length)
    throw RangeError("Duplicate current floor pack");

  // Discovery proves one path to the floor, not that every required dependency
  // is present. Resolve the entire forward closure under the existing limit.
  const editions = new Map<string, FloorManifest[]>();
  for (const manifest of manifests) {
    const key = release(manifest);
    const list = editions.get(key);
    if (list) list.push(manifest);
    else editions.set(key, [manifest]);
  }
  const selected = new Map<string, { manifest: FloorManifest; pin: PackPin }>();
  const queue = [...roots];
  for (let i = 0; i < queue.length; i++) {
    const manifest = queue[i];
    if (!manifest) throw Error("Missing executable pack manifest");
    const pin = await pinFor(manifest);
    const prior = selected.get(pin.namespace);
    if (prior) {
      if (!matches(prior.pin, pin)) throw RangeError("Conflicting floor pack editions");
      continue;
    }
    if (selected.size >= 32) throw RangeError("Floor installation pack budget exceeded");
    selected.set(pin.namespace, { manifest, pin });
    for (const dependency of manifest.dependencies) {
      const installed = base.metadata.packPin(dependency.namespace);
      if (installed && matches(installed, dependency)) continue;
      const candidates = editions.get(release(dependency)) ?? [];
      const found = [];
      for (const candidate of candidates)
        if (matches(await pinFor(candidate), dependency)) found.push(candidate);
      const [exact] = found;
      if (!exact || found.length !== 1) throw RangeError("Missing or duplicate floor dependency");
      queue.push(exact);
    }
  }
  return extendFurnishing(
    [...selected.values()].map(({ manifest }) => manifest),
    semantics,
  );
}

let active: Promise<FloorCatalog> | undefined;
/** @param edition - Current player installation, previous stock-only or chair-only historical inputs.
 * @returns Immutable catalog and rules for the selected build. */
export function playerFloorEdition(edition: boolean | "stock" = false) {
  if (edition === true || edition === "stock") return installedFurnishing(edition === true);
  return (active ??= Promise.all([
    import("../../assets/committed/installed-packs"),
    installation.semantics(floorContext.setting),
  ]).then(([{ bundledAssetPacks }, semantics]) =>
    installPlayerFloor(bundledAssetPacks, semantics),
  ));
}

/** @param lock - Exact previously issued catalog address. @returns Its installed matching assembly. */
export async function playerFloorForLock(lock: string) {
  const current = await playerFloorEdition();
  return current.metadata.lock === lock ? current : forFloorLock(lock);
}
