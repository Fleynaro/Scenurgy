import type { AssetRecipeRecord, GalleryValues } from "@scenurgy/asset-sdk";
import type { RigidFixtureProvider } from "@scenurgy/asset-sdk/rigid-fixture";
export type { RigidFixturePin, RigidFixtureProvider } from "@scenurgy/asset-sdk/rigid-fixture";
import { canonicalHash, canonicalJson, loadCatalog } from "@scenurgy/contracts";
import type { QualifiedSymbol, SymbolDefinition } from "@scenurgy/contracts";

export interface RigidFixtureFields {
  readonly id: string;
  readonly label: string;
  readonly fields: readonly {
    readonly id: string;
    readonly label: string;
    readonly initial: string;
    readonly min: number;
    readonly max: number;
    readonly step: number;
    readonly choices?: readonly string[];
  }[];
}

/** The host explicitly links one analytical builder to a separate catalog.
 * No discovery by text, scan of the Gallery, or modification of a static pin. */
export async function installRigidFixture(
  item: RigidFixtureProvider,
  provider: QualifiedSymbol,
  manifest: {
    readonly namespace: string;
    readonly version: string;
    readonly symbols: readonly SymbolDefinition[];
  },
) {
  const packageDigest = await canonicalHash(manifest);
  const manifestBytes = new TextEncoder().encode(canonicalJson(manifest));
  const metadata = await loadCatalog(
    [{ namespace: manifest.namespace, version: manifest.version, digest: packageDigest }],
    { read: (pin) => Promise.resolve(pin.digest === packageDigest ? manifestBytes : undefined) },
  );
  const pin = { catalog: metadata.lock, packageDigest };
  const interaction = {
    ...pin,
    provider,
    recipeVersion: 2,
    read: (recipe: AssetRecipeRecord) => item.interactionProfile(pin, recipe),
  } as const;
  return Object.freeze({
    metadata,
    interaction,
    parameterize: (value: unknown) => item.interactionParameters(value),
    prepare: (edits: GalleryValues, dependencyFingerprint: string, signal: AbortSignal) =>
      item.prepareInteraction(pin, edits, dependencyFingerprint, signal),
    build: (recipe: AssetRecipeRecord, signal: AbortSignal) =>
      item.buildInteraction(pin, recipe, signal),
  });
}
