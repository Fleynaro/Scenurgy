import { linkAssetProvider } from "@scenurgy/asset-sdk";
import type { InstalledProvider } from "@scenurgy/asset-sdk";
import type { PackPin, SymbolDefinition } from "@scenurgy/contracts";
import { chairDimensions, decodeChairParameters } from "./chair/parameters";
import { decodeChairRecipe, JoineryChairProvider } from "./chair/provider";
import { interior } from "./chair/stock";

/** Public, data-only semantic declarations owned by this pack. */
const chairSymbols: readonly SymbolDefinition[] = [
  { id: interior("Chair"), kind: "type", label: "Chair", aliases: ["chair"] },
  ...["Seat", "Leg", "Post", "Rail", "Backrest", "Cushion"].map(
    (name): SymbolDefinition => ({ id: interior(name), kind: "type", label: name }),
  ),
  ...[
    "oak",
    "walnut",
    "leather",
    "oakOil",
    "walnutOil",
    "saddleLeather",
    "endGrain",
    "cutPadding",
    "groundContact",
    "seatedPose",
  ].map((name): SymbolDefinition => ({ id: interior(name), kind: "value", label: name })),
  {
    id: interior("joineryChair"),
    kind: "provider",
    label: "Joinery chair",
    outputs: [interior("Chair")],
  },
];

/** Versioned manifest that can be validated and discovered before any constructor executes. */
export const interiorManifest = {
  schemaVersion: 1,
  namespace: "interior",
  version: "1.0.0",
  dependencies: [],
  symbols: chairSymbols,
} as const;

/** @param pin - Exact digest-verified installation metadata. @returns Trusted chair operation linked to that manifest. */
export function linkInteriorChair(pin: PackPin): InstalledProvider {
  return linkAssetProvider({
    pin,
    id: interior("joineryChair"),
    params: decodeChairParameters,
    prepared: decodeChairRecipe,
    create: () => new JoineryChairProvider(pin.digest),
  });
}

export { chairDimensions, decodeChairParameters, JoineryChairProvider };
export type { ChairParameters } from "./chair/parameters";
export type { ChairRecipe } from "./chair/provider";
