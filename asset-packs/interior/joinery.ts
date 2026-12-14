/** Native joinery construction may be loaded without installing room layout,
 * rules or any World services. Keep these manifests byte-for-byte compatible
 * with the historical public pack exports. */
import { linkAssetProvider, type InstalledProvider } from "@scenurgy/asset-sdk";
import type { PackPin, SymbolDefinition } from "@scenurgy/contracts";
import { chairDimensions, decodeChairParameters } from "./builders/chair/parameters";
import { decodeChairRecipe, JoineryChairProvider } from "./builders/chair/provider";
import { interior } from "./builders/chair/stock";
import { decodeTableParameters, tableDimensions } from "./builders/table/parameters";
import { decodeTableRecipe, JoineryTableProvider } from "./builders/table/provider";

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

/** Retained historical chair-only manifest with its original exact bytes and pins. */
export const interiorManifest1_0 = {
  schemaVersion: 1,
  namespace: "interior",
  version: "1.0.0",
  dependencies: [],
  symbols: chairSymbols,
} as const;

/** Versioned manifest that can be validated and discovered before any constructor executes. */
export const interiorManifest = {
  ...interiorManifest1_0,
  version: "1.1.0",
  symbols: [
    ...chairSymbols,
    { id: interior("Table"), kind: "type", label: "Table", aliases: ["table"] },
    { id: interior("Tabletop"), kind: "type", label: "Tabletop" },
    { id: interior("TrestleFoot"), kind: "type", label: "Trestle foot" },
    { id: interior("tabletopPlacement"), kind: "value", label: "Tabletop placement" },
    { id: interior("tabletopSupport"), kind: "value", label: "Tabletop support" },
    {
      id: interior("joineryTable"),
      kind: "provider",
      label: "Joinery table",
      outputs: [interior("Table")],
    },
  ] satisfies readonly SymbolDefinition[],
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

/** @param pin - Installed verified manifest metadata declaring the table. @returns Typed table operation registration. */
export function linkInteriorTable(pin: PackPin): InstalledProvider {
  return linkAssetProvider({
    pin,
    id: interior("joineryTable"),
    params: decodeTableParameters,
    prepared: decodeTableRecipe,
    create: () => new JoineryTableProvider(pin.digest),
  });
}

export { chairDimensions, decodeChairParameters, JoineryChairProvider };
export { decodeTableParameters, tableDimensions, JoineryTableProvider };
export type { ChairParameters } from "./builders/chair/parameters";
export type { ChairRecipe } from "./builders/chair/provider";
export type { TableParameters } from "./builders/table/parameters";
export type { TableRecipe } from "./builders/table/provider";
