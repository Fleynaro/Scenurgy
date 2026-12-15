import type { SymbolDefinition } from "@scenurgy/contracts";
import { roadProvider, localSymbol } from "../provider";
import { decodeVaz2110, tenFields } from "./parameters";
import { assemble } from "./assembly";
export { decodeVaz2110, tenFields, type TenParameters } from "./parameters";

const ten = roadProvider("vaz2110", "Vaz2110", tenFields.length, decodeVaz2110, assemble);
export const Vaz2110Builder = ten.Builder;
export const linkVaz2110 = ten.link;
export const tenSymbols: readonly SymbolDefinition[] = [
  ...ten.symbols,
  ...["ReflexPanel", "HeaterControl"].map(
    (label): SymbolDefinition => ({ id: localSymbol(label), kind: "type", label }),
  ),
];

export type Vaz2110Builder = InstanceType<typeof Vaz2110Builder>;
