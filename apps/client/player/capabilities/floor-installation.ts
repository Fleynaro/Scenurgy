import { canonicalHash } from "@scenurgy/contracts";
import type { PackPin } from "@scenurgy/contracts";
import type { AssetProviderPack } from "@scenurgy/asset-sdk";
import {
  extendFurnishing,
  forFloorLock,
  installedFurnishing,
} from "@scenurgy/world-host/furnishing";
import type { FloorCatalog, FloorManifest } from "@scenurgy/world-host/furnishing";

const matches = (a: PackPin, b: PackPin) =>
  a.namespace === b.namespace && a.version === b.version && a.digest === b.digest;

/** @param packs - Trusted build-time registrations, including retained dependency artifacts.
 * @returns The ordinary stock installation extended by current modules targeting its exact public interface.
 * All transitive dependencies must have matching executable edition data in the same installation. */
export async function installPlayerFloor(
  packs: readonly AssetProviderPack[],
): Promise<FloorCatalog> {
  const base = await installedFurnishing();
  const roots = packs
    .map((pack) => pack.current.manifest)
    .filter((manifest) => manifest.dependencies.some((pin) => matches(pin, base.pin)));
  if (!roots.length) return base;
  if (new Set(roots.map((manifest) => manifest.namespace)).size !== roots.length)
    throw RangeError("Duplicate current floor pack");
  const editions = packs.flatMap((pack) => [pack.current, ...(pack.retained ?? [])]);
  const selected = new Map<string, { manifest: FloorManifest; pin: PackPin }>();
  const queue = [...roots];
  for (let i = 0; i < queue.length; i++) {
    const manifest = queue[i];
    if (!manifest) throw Error("Missing executable pack manifest");
    const digest = await canonicalHash(manifest);
    const pin = { namespace: manifest.namespace, version: manifest.version, digest };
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
      const candidates = editions.filter(
        ({ manifest: m }) =>
          m.namespace === dependency.namespace && m.version === dependency.version,
      );
      const found = [];
      for (const candidate of candidates)
        if ((await canonicalHash(candidate.manifest)) === dependency.digest)
          found.push(candidate.manifest);
      const [exact] = found;
      if (!exact || found.length !== 1) throw RangeError("Missing or duplicate floor dependency");
      queue.push(exact);
    }
  }
  return extendFurnishing([...selected.values()].map(({ manifest }) => manifest));
}

let active: Promise<FloorCatalog> | undefined;
/** @param edition - Current player installation, previous stock-only or chair-only historical inputs.
 * @returns Immutable catalog and rules for the selected build. */
export function playerFloorEdition(edition: boolean | "stock" = false) {
  if (edition === true || edition === "stock") return installedFurnishing(edition === true);
  return (active ??= import("../../assets/committed/installed-packs").then(
    ({ bundledAssetPacks }) => installPlayerFloor(bundledAssetPacks),
  ));
}

/** @param lock - Exact previously issued catalog address. @returns Its installed matching assembly. */
export async function playerFloorForLock(lock: string) {
  const current = await playerFloorEdition();
  return current.metadata.lock === lock ? current : forFloorLock(lock);
}
