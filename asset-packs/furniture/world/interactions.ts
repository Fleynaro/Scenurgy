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

async function install() {
  const packageDigest = await canonicalHash(dresserRuntime);
  const manifestBytes = new TextEncoder().encode(canonicalJson(dresserRuntime));
  const metadata = await loadCatalog(
    [
      {
        namespace: dresserRuntime.namespace,
        version: dresserRuntime.version,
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
