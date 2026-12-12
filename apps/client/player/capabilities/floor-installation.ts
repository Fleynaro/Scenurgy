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

const matches = (a: PackPin, b: PackPin) =>
  a.namespace === b.namespace && a.version === b.version && a.digest === b.digest;

/** @param packs - Trusted build-time registrations, including retained dependency artifacts.
 * @param semantics - Trusted declarative programs and measured predicates, at their own exact pins.
 * @returns The ordinary stock installation extended by current modules targeting its exact public interface.
 * All transitive dependencies must have matching executable edition data in the same installation. */
export async function installPlayerFloor(
  packs: readonly AssetProviderPack[],
  semantics: readonly LinkedSemantics[] = [],
): Promise<FloorCatalog> {
  const base = await installedFurnishing();
  const roots = packs
    .flatMap((pack) => [pack.current, ...(pack.families ?? [])].map((edition) => edition.manifest))
    .filter((manifest) => manifest.dependencies.some((pin) => matches(pin, base.pin)));
  if (!roots.length && !semantics.length) return base;
  if (new Set(roots.map((manifest) => manifest.namespace)).size !== roots.length)
    throw RangeError("Duplicate current floor pack");
  const editions = packs.flatMap((pack) => [
    pack.current,
    ...(pack.families ?? []),
    ...(pack.retained ?? []),
  ]);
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
