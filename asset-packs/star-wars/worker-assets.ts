import type { AssetProviderPack } from "@scenurgy/asset-sdk";
import type { SymbolDefinition } from "@scenurgy/contracts";
import { arclightDesign, starKey } from "./cruiser/identity";
import { symbols } from "./cruiser/materials";

/** Host-selected setting for the cruiser type, model family and its component vocabulary. */
export const starWarsSetting = starKey("galaxy");
const settings = [starWarsSetting] as const;
const cruiser = starKey("Cruiser");
export const provider = starKey("arclightCruiser");

/** Versioned metadata used to discover the procedural family before constructing a provider. */
export const starWarsManifest = {
  schemaVersion: 1,
  namespace: "star-wars",
  version: "1.0.0",
  dependencies: [],
  symbols: [
    { id: starWarsSetting, kind: "setting", label: "Star Wars" },
    { id: cruiser, kind: "type", label: "Cruiser", aliases: ["cruiser"], settings },
    {
      id: arclightDesign,
      kind: "design",
      label: "Arclight class",
      aliases: ["arclight"],
      design: { type: cruiser, edition: "v1" },
      settings,
    },
    { id: provider, kind: "provider", label: "Arclight cruiser", outputs: [cruiser], settings },
    ...symbols.map((symbol) => ({ ...symbol, settings })),
  ] satisfies readonly SymbolDefinition[],
} as const;

/** The player can read the manifest alongside unrelated settings. Load the
 * mesh code only when a worker actually links this exact artifact. */
export default {
  current: {
    manifest: starWarsManifest,
    link: async (pin) => {
      const { linkArclight } = await import("./index");
      return [linkArclight(pin)];
    },
  },
} satisfies AssetProviderPack;
