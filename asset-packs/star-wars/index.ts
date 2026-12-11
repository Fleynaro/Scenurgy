import { linkAssetProvider } from "@scenurgy/asset-sdk";
import type { InstalledProvider } from "@scenurgy/asset-sdk";
import type { PackPin, SymbolDefinition } from "@scenurgy/contracts";
import { ArclightBuilder, decodeArclightRecipe } from "./cruiser/builder";
import { arclightDesign, starKey } from "./cruiser/identity";
import { symbols } from "./cruiser/materials";
import { decodeArclightParameters } from "./cruiser/parameters";

/** Host-selected setting for the cruiser type, model family and its component vocabulary. */
export const starWarsSetting = starKey("galaxy");
const settings = [starWarsSetting] as const;
const cruiser = starKey("Cruiser");
const provider = starKey("arclightCruiser");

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

/** @param pin - Host-verified edition of this pack. @returns Its worker-local, codec-checked cruiser operation. */
export function linkArclight(pin: PackPin): InstalledProvider {
  return linkAssetProvider({
    pin,
    id: provider,
    params: decodeArclightParameters,
    prepared: decodeArclightRecipe,
    create: () => new ArclightBuilder(pin.digest),
  });
}

export { ArclightBuilder, arclightDesign, decodeArclightParameters, decodeArclightRecipe, starKey };
export type { ArclightRecipe } from "./cruiser/builder";
export type { ArclightParameters } from "./cruiser/parameters";
