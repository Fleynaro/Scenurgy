import type { AssetRecipeRecord, GalleryValues } from "@scenurgy/asset-sdk";
import { canonicalHash, canonicalJson, loadCatalog } from "@scenurgy/contracts";
import dresser from "../storage/dresser";
import { key } from "../catalog/stock";

const dresserRuntime = {
  namespace: "furniture",
  version: "2.0.0",
  schemaVersion: 1,
  dependencies: [],
  symbols: [
    ...dresser.symbols,
    {
      kind: "value" as const,
      id: key("runtimeDresser"),
      label: "Interactive native drawer bank, hard boxes on the loaded structural leaves",
    },
  ],
} as const;

export const dresserScenarioRules = Object.freeze({
  setting: key("dresserScenario"),
  operation: key("matchesDresserJoinery"),
});
const scenarioManifest = {
  ...dresserRuntime,
  version: "2.1.0",
  symbols: [
    ...dresserRuntime.symbols,
    {
      kind: "setting" as const,
      id: dresserScenarioRules.setting,
      label: "Dedicated drawer interaction scenario",
    },
    {
      kind: "operation" as const,
      id: dresserScenarioRules.operation,
      label: "The case is built to the complete admitted joinery parameters",
      signature: {
        args: [{ kind: "entity" as const }, { kind: "text" as const }],
        result: { kind: "boolean" as const },
      },
    },
  ],
} as const;
async function install(manifest: typeof dresserRuntime | typeof scenarioManifest = dresserRuntime) {
  const packageDigest = await canonicalHash(manifest);
  const manifestBytes = new TextEncoder().encode(canonicalJson(manifest));
  const metadata = await loadCatalog(
    [
      {
        namespace: manifest.namespace,
        version: manifest.version,
        digest: packageDigest,
      },
    ],
    { read: (pin) => Promise.resolve(pin.digest === packageDigest ? manifestBytes : undefined) },
  );
  const pin = { catalog: metadata.lock, packageDigest };
  const provider = key("make.dresser");
  const interaction = {
    ...pin,
    provider,
    recipeVersion: 2,
    read: (recipe: AssetRecipeRecord) => dresser.interactionProfile(pin, recipe),
  } as const;
  return Object.freeze({
    metadata,
    interaction,
    parameterize: dresser.interactionParameters,
    prepare: (edits: GalleryValues, dependencyFingerprint: string, signal: AbortSignal) =>
      dresser.prepareInteraction(pin, edits, dependencyFingerprint, signal),
    build: (recipe: AssetRecipeRecord, signal: AbortSignal) =>
      dresser.buildInteraction(pin, recipe, signal),
  });
}
let installed: ReturnType<typeof install> | undefined;

/** Opt-in host install for the exact dresser recipe: no migration of the
 * signed Site stock, render-only Gallery catalog, or static furniture v1. */
export function installFurnitureInteractions() {
  return (installed ??= install());
}

let scenario: ReturnType<typeof install> | undefined;

/** Explicit scenario edition; the existing v2 native pin remains immutable. */
export function dresserWorldInstallation() {
  return (scenario ??= install(scenarioManifest));
}
