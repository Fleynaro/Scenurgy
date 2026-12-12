import { frontageTypes } from "./houses/frontage";
import type { AssetProviderPack } from "@scenurgy/asset-sdk";
import type { PackPin, SymbolDefinition } from "@scenurgy/contracts";
import { finishes } from "./houses/draft";
import { houses, legacyHouses } from "./houses/symbols";
import { wingTypes } from "./houses/annex";
import { terraceTypes } from "./houses/terraces";
import { roofTypes } from "./houses/roof";
import { facadeTypes } from "./houses/facade";
import { interiorTypes } from "./houses/interior";

// Shared joinery and glass vocabulary is registered once across the whole assembly.
const vocabulary = new Set([
  ...wingTypes,
  ...terraceTypes,
  ...roofTypes,
  ...facadeTypes,
  ...interiorTypes,
]);
const values = [
  "levelSite",
  "entry",
  "fixedArchitecture",
  "stone",
  "wood",
  "metal",
  "ceramic",
  "glass",
  "brick",
  "plaster",
  "diffuser",
  "weatheredStock",
];
/** @param symbols - Catalog names belonging to this edition.
 * @param version - Immutable version inside that namespace.
 * @param extended - Whether this edition includes the second set of frontage parts.
 * @returns Stable, ordered symbols. Retained manifests must still hash to their original pins. */
function manifest(symbols: typeof houses, version: string, extended: boolean) {
  const { namespace, key, paint, provider } = symbols;
  const types = (label: string): SymbolDefinition => ({ id: key(label), label, kind: "type" });
  return {
    schemaVersion: 1,
    namespace,
    version,
    dependencies: [],
    symbols: [
      {
        id: key("House"),
        label: "Residential house",
        kind: "type",
        aliases: ["house", "dwelling"],
      },
      {
        id: provider,
        label: "Residential house builder",
        kind: "provider",
        outputs: [key("House")],
      },
      ...Array.from(vocabulary, types),
      ...values.map((label): SymbolDefinition => ({ id: key(label), label, kind: "value" })),
      ...finishes.map(
        (role): SymbolDefinition => ({ id: paint(role), label: "House " + role, kind: "value" }),
      ),
      ...(extended ? frontageTypes.map(types) : []),
    ] satisfies readonly SymbolDefinition[],
  } as const;
}
export const buildingsManifest = manifest(houses, "1.0.0", true);
export const legacyHousesManifest1_0 = manifest(legacyHouses, "1.0.0", false);
export const legacyHousesManifest1_1 = manifest(legacyHouses, "1.1.0", true);

/** @param pin - Exact digest verified by the worker. @returns Only the installed house operation. */
const link = async (pin: PackPin) => [(await import("./houses")).linkHouse(pin)];
export default {
  current: { manifest: buildingsManifest, link },
  retained: [
    { manifest: legacyHousesManifest1_1, link },
    { manifest: legacyHousesManifest1_0, link },
  ],
} satisfies AssetProviderPack;
