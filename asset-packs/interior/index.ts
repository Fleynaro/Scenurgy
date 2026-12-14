import { floorPolicy } from "./semantics/layout-vocabulary";
import {
  decodePlacedFloorRead,
  placedFloorSupportQuery,
  type InstalledProvider,
} from "@scenurgy/asset-sdk";
import { freezeData, type PackPin, type SymbolDefinition } from "@scenurgy/contracts";
import { interior } from "./builders/chair/stock";
import { interiorManifest, linkInteriorChair } from "./joinery";
export * from "./joinery";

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
