import { floorPolicy } from "./semantics/layout-vocabulary";
import {
  decodePlacedFloorRead,
  linkAssetProvider,
  placedFloorSupportQuery,
} from "@scenurgy/asset-sdk";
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

/** Independently owned optional joinery capability. The app supplies the
 * old room evidence and owns the World authority. Neither is a Chair builder. */
export const placedJoineryFloorUse = freezeData({
  version: "placed-floor-joinery/v1",
  provider: interior("joineryChair"),
  output: interior("Chair"),
  clearance: interior("keepUseClear"),
  sourceField: interior("placedFloorIntent.v1"),
});

/** Exact successor manifest for the joined reader only; no retained
 * generic furnishing stock or current asset-browser versions are changed. */
export const placedJoineryManifest = freezeData({
  ...functionalInteriorManifest,
  version: "1.3.0",
  symbols: [
    ...functionalInteriorManifest.symbols.map((s) =>
      s.id === placedJoineryFloorUse.provider
        ? { ...s, planReads: [placedFloorSupportQuery.contract] }
        : s,
    ),
    {
      id: placedJoineryFloorUse.clearance,
      kind: "operation",
      label: "Keep this standing or working volume free around the placed furnishing",
      signature: { args: [{ kind: "entity" }, { kind: "geometry" }], result: { kind: "boolean" } },
    },
  ] satisfies readonly SymbolDefinition[],
});

/** @param pin - Exact optional Interior manifest pin. @returns The actual
 * Chair operation requiring authoritative measured placed support. Geometry,
 * semantic parts, collider and other native controls use the existing builder. */
export function linkPlacedJoineryChair(pin: PackPin): InstalledProvider {
  const original = linkInteriorChair(pin);
  return {
    ...original,
    open() {
      const operation = original.open();
      return {
        ...operation,
        async prepare(input, control) {
          control.signal.throwIfAborted();
          const read = input.reads[0];
          if (!read && !input.reads.length)
            return { kind: "NeedsDependencies", reads: [placedFloorSupportQuery] };
          const support = read && decodePlacedFloorRead(read);
          if (
            !support ||
            input.reads.length !== 1 ||
            support.floor.frame !== input.frame ||
            support.floor.height !== input.scope.min[1] ||
            support.floor.min[0] !== input.scope.min[0] ||
            support.floor.min[1] !== input.scope.min[2] ||
            support.floor.max[0] !== input.scope.max[0] ||
            support.floor.max[1] !== input.scope.max[2]
          )
            return { kind: "Unknown", reason: "IncompleteContext" };
          return operation.prepare(input, control);
        },
      };
    },
  };
}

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
