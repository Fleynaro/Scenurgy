import type { AssetProviderPack } from "@scenurgy/asset-sdk";
import type { SymbolDefinition } from "@scenurgy/contracts";
import { arclightDesign, starKey } from "./cruiser/identity";
import { symbols } from "./cruiser/materials";

import { venatorDesign } from "./venator/parameters";
import { extraSymbols } from "./venator/materials";

/** Host-selected setting for the cruiser type, model family and its component vocabulary. */
export const starWarsSetting = starKey("galaxy");
const settings = [starWarsSetting] as const;
const cruiser = starKey("Cruiser");
export const provider = starKey("arclightCruiser");
export const venator = starKey("venatorCruiser");

/** Retained Arclight-only manifest. Its digest identifies existing saves and prepared recipes. */
export const starWarsManifest1_0 = {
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

/** Both procedural classes produce the same setting-scoped type under separate design pins. */
export const starWarsManifest = {
  ...starWarsManifest1_0,
  version: "1.1.0",
  symbols: [
    ...starWarsManifest1_0.symbols,
    {
      id: venatorDesign,
      kind: "design",
      label: "Venator-class Star Destroyer",
      aliases: ["venator"],
      design: { type: cruiser, edition: "v1" },
      settings,
    },
    { id: venator, kind: "provider", label: "Venator cruiser", outputs: [cruiser], settings },
    ...extraSymbols.map((symbol) => ({ ...symbol, settings })),
  ] satisfies readonly SymbolDefinition[],
} as const;

/** The player can read the manifest alongside unrelated settings. Load the
 * mesh code only when a worker actually links this exact artifact. */
export default {
  current: {
    manifest: starWarsManifest,
    link: async (pin) => {
      const { linkArclight, linkVenator } = await import("./index");
      return [linkArclight(pin), linkVenator(pin)];
    },
  },
  retained: [
    {
      manifest: starWarsManifest1_0,
      link: async (pin) => {
        const { linkArclight } = await import("./index");
        return [linkArclight(pin)];
      },
    },
  ],
} satisfies AssetProviderPack;
