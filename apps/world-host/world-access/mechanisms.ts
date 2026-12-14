import { hashAssetRecipe, validatePreparedAsset } from "@scenurgy/asset-sdk";
import type { AssetRecipeRecord } from "@scenurgy/asset-sdk";
import { mechanismAddressKey, validateMechanismManifest } from "@scenurgy/asset-sdk/mechanisms";
import type { MechanismManifest } from "@scenurgy/asset-sdk/mechanisms";
import { ContractFault, parseSymbol } from "@scenurgy/contracts";
import type { AssetBinding, WorldMechanismAddress, WorldMechanismProfile } from "@scenurgy/world";

/** Host installation, never a Gallery registration. Immutable World pins select the decoder. */
export interface InstalledMechanismCapability {
  readonly catalog: string;
  readonly provider: string;
  readonly packageDigest: string;
  readonly recipeVersion: number;
  /** Decode the manifest from the retained source, not a live model or UI.
   * A provider may return a promise when deterministic admission needs a
   * hash. Synchronous decoders can still use short-lived scratch storage. */
  readonly read: (recipe: AssetRecipeRecord) => unknown;
}

type Index = ReadonlyMap<string, WorldMechanismProfile>;
const noControls: Index = new Map();

function pinKey(pin: Omit<InstalledMechanismCapability, "read">): string {
  return JSON.stringify([pin.catalog, pin.provider, pin.packageDigest, pin.recipeVersion]);
}

/** Resolves only provider code and data pinned by the original asset binding. */
export class InstalledWorldMechanisms {
  readonly #decoders = new Map<string, InstalledMechanismCapability["read"]>();
  // Reuse a verified recipe on repeated input, without pinning an evicted or discarded World.
  readonly #resolved = new WeakMap<AssetRecipeRecord, Promise<Index>>();

  public constructor(links: readonly InstalledMechanismCapability[]) {
    if (links.length > 4096)
      throw new ContractFault(
        "BudgetExceeded",
        "/world/mechanisms",
        "Too many installed mechanism links",
      );
    for (const link of links) {
      const key = pinKey(link);
      const isDigest = (value: string) => value.length === 64 && /^[a-f0-9]{64}$/u.test(value);
      if (
        !isDigest(link.catalog) ||
        !isDigest(link.packageDigest) ||
        !Number.isSafeInteger(link.recipeVersion) ||
        link.recipeVersion < 1 ||
        this.#decoders.has(key)
      )
        throw new ContractFault(
          "InvalidAsset",
          "/world/mechanisms",
          "Invalid or duplicate mechanism capability pins",
        );
      parseSymbol(link.provider, "/world/mechanisms/provider");
      this.#decoders.set(key, link.read);
    }
  }

  /** @returns Exact checked profile, or undefined if this World recipe has no such installed occurrence. */
  public async resolve(
    binding: AssetBinding,
    address: WorldMechanismAddress,
  ): Promise<WorldMechanismProfile | undefined> {
    if (binding.owner !== address.owner || !Object.isFrozen(binding.recipe)) return undefined;
    const recipe = binding.recipe;
    const read = this.#decoders.get(pinKey(recipe));
    if (!read) return undefined;
    let index = this.#resolved.get(recipe);
    if (!index) {
      index = this.load(recipe, read);
      this.#resolved.set(recipe, index);
    }
    return (await index).get(
      mechanismAddressKey({ path: address.occurrencePath, id: address.controlId }),
    );
  }

  private async load(
    recipe: AssetRecipeRecord,
    read: InstalledMechanismCapability["read"],
  ): Promise<Index> {
    // A cold World binds detached inert data. No previously evaluated runtime object is evidence.
    const { digest: expected, ...data } = recipe;
    if ((await hashAssetRecipe(data)) !== expected)
      throw new ContractFault(
        "InvalidAsset",
        "/world/mechanisms/recipe",
        "Retained mechanism recipe digest mismatch",
      );
    const decoded = read(recipe);
    // Copy synchronous scratch before yielding. Asynchronous sources return
    // an independent inventory and share this same per-recipe cold load.
    const parsed: unknown = decoded instanceof Promise ? await decoded : decoded;
    if (parsed === undefined) return noControls;
    const prepared = validatePreparedAsset(recipe);
    const names = new Set<string>(prepared.construction.parts.map((part) => part.id));
    let manifest: MechanismManifest;
    try {
      validateMechanismManifest(parsed, names);
      manifest = parsed;
    } catch {
      throw new ContractFault(
        "InvalidAsset",
        "/world/mechanisms/manifest",
        "Invalid retained mechanism manifest or output part",
      );
    }
    return new Map(
      manifest.controls.map((control) => [
        mechanismAddressKey(control),
        Object.freeze({
          initial: control.initial,
          durationTicks: control.durationTicks,
          ...(control.stops === undefined
            ? {}
            : {
                // The decoder may reuse mutable provider scratch; retain only detached fields.
                stops: Object.freeze(
                  control.stops.map(({ id, label, value }) => Object.freeze({ id, label, value })),
                ),
              }),
        }),
      ]),
    );
  }
}
