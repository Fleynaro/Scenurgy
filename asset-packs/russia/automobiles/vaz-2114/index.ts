import { roadProvider } from "../provider";
import { decodeVaz2114, samaraIIFields } from "./parameters";
import { assemble } from "./assembly";
export { decodeVaz2114, samaraIIFields, type SamaraIIParameters } from "./parameters";

const family = roadProvider("vaz2114", "Vaz2114", samaraIIFields.length, decodeVaz2114, assemble);
export const Vaz2114Builder = family.Builder;
export const linkVaz2114 = family.link;
export const samaraIISymbols = family.symbols;
export type Vaz2114Builder = InstanceType<typeof Vaz2114Builder>;
