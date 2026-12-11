import { floorPolicy } from "./semantics/layout-vocabulary";
import { linkAssetProvider } from "@scenurgy/asset-sdk";
import type { InstalledProvider } from "@scenurgy/asset-sdk";
import { freezeData } from "@scenurgy/contracts";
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

/** Additive functional interfaces. Leave the original 1.0 and 1.1 bytes available for restores. */
export const functionalInteriorManifest = {
  ...interiorManifest,
  version: "1.2.0",
  symbols: [
    { kind: "type", id: floorPolicy.surface, label: "Work surface" },
    { kind: "type", id: floorPolicy.seating, label: "Seating" },
    ...interiorManifest.symbols.map((symbol) => {
      if (symbol.id === floorPolicy.station) return { ...symbol, parents: [floorPolicy.surface] };
      if (symbol.id === floorPolicy.member) return { ...symbol, parents: [floorPolicy.seating] };
      return symbol;
    }),
  ] satisfies readonly SymbolDefinition[],
} as const;

/** Parameter projections for the exact physical operations of the joinery pack. A different
 * pack producing the same semantic type does not thereby accept either joinery input codec.
 * Shared between the 1.1 and 1.2 manifests, whose operation IDs and stock domains are identical. */
export const joineryStockParameters: readonly {
  readonly provider: string;
  readonly type: string;
  readonly fields: Readonly<Record<string, readonly string[]>>;
}[] = freezeData([
  {
    provider: interior("joineryChair"),
    type: floorPolicy.member,
    fields: floorPolicy.parameters[floorPolicy.member],
  },
  {
    provider: interior("joineryTable"),
    type: floorPolicy.station,
    fields: floorPolicy.parameters[floorPolicy.station],
  },
]);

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

export { FloorPlacement } from "./layout/placement";
export type { FloorLayout, FloorRect, FloorItem, FloorResult } from "./layout/placement";
export type { FloorUsePort } from "./layout/seated-use";
export { floorUsePorts, seatedUseSamples } from "./layout/seated-use";
export { verifyFloorLayout } from "./layout/verification";
export type { FloorMeasurement } from "./layout/verification";
export {
  floorRules,
  historicalFloorRuleGuide,
  floorRuleGuide,
  layoutSymbols,
  floorGoals,
  goalSymbols,
} from "./semantics/layout";
export { floorPolicy, historicalPolicy } from "./semantics/layout-vocabulary";
