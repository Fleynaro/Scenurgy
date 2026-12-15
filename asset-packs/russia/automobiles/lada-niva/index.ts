import { roadProvider } from "../provider";
import { decodeLadaNiva, nivaFields } from "./parameters";
import { assemble } from "./assembly";
export { decodeLadaNiva, nivaFields, type NivaParameters } from "./parameters";
const niva = roadProvider("ladaNiva", "LadaNiva", nivaFields.length, decodeLadaNiva, assemble);
export const LadaNivaBuilder = niva.Builder;
export const linkLadaNiva = niva.link;
export const nivaSymbols = niva.symbols;
export type LadaNivaBuilder = InstanceType<typeof LadaNivaBuilder>;
