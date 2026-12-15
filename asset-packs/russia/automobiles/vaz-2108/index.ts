import { roadProvider } from "../provider";
import { decodeVaz2108, samaraFields } from "./parameters";
import { assemble } from "./assembly";
export { decodeVaz2108, samaraFields, type SamaraParameters } from "./parameters";

const samara = roadProvider("vaz2108", "Vaz2108", samaraFields.length, decodeVaz2108, assemble);
export const Vaz2108Builder = samara.Builder;
export const linkVaz2108 = samara.link;
export const samaraSymbols = samara.symbols;
export type Vaz2108Builder = InstanceType<typeof Vaz2108Builder>;
