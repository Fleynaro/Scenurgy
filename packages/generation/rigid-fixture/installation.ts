import type {
  AssetRecipeRecord,
  BuiltAsset,
  GalleryValues,
  PreparedAsset,
} from "@scenurgy/asset-sdk";
import type { GalleryFinish } from "@scenurgy/asset-sdk/gallery-provider";
import type { MechanismManifest } from "@scenurgy/asset-sdk/mechanisms";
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

/** Authored recipe and full contact inventory. Re-reading a committed profile
 * must not allocate GPU buffers, call a renderer or rematerialize the object. */
type PreparedFixture = PreparedAsset & {
  readonly outputType: QualifiedSymbol;
  readonly mechanisms: MechanismManifest;
  readonly parameters: GalleryValues;
};
export interface RigidFixturePin {
  readonly catalog: string;
  readonly packageDigest: string;
}
export interface RigidFixtureProvider {
  interactionParameters(input: unknown): GalleryValues;
  interactionProfile(pin: RigidFixturePin, recipe: AssetRecipeRecord): MechanismManifest;
  prepareInteraction(
    pin: RigidFixturePin,
    edits: GalleryValues,
    dependencyFingerprint: string,
    signal: AbortSignal,
  ): Promise<PreparedFixture>;
  buildInteraction(
    pin: RigidFixturePin,
    recipe: AssetRecipeRecord,
    signal: AbortSignal,
  ): Promise<{
    readonly prepared: PreparedFixture;
    readonly built: BuiltAsset;
    readonly palette: Record<string, GalleryFinish>;
  }>;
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
