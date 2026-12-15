import { roadProvider, stockSymbols } from "../provider";
import { decodeVaz2105, vazFields } from "./parameters";
import { assemble } from "./assembly";
export { decodeVaz2105, vazFields, type VazParameters } from "./parameters";
export { localSymbol } from "../provider";

const classic = roadProvider("vaz2105", "Vaz2105", vazFields.length, decodeVaz2105, assemble);
export const Vaz2105Builder = classic.Builder;
export type Vaz2105Builder = InstanceType<typeof Vaz2105Builder>;
export const linkVaz2105 = classic.link;
export const vazSymbols = [...classic.symbols, ...stockSymbols];
