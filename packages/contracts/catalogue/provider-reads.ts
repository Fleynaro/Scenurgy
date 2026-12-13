import { array, reject } from "../admission/decode";
import { parseSymbol } from "../values/identity";

/**
 * @param value - Exact data-only list supplied by an installed provider manifest.
 * @param path - Source pointer for diagnostics.
 * @returns Immutable declarations only. A host still needs a trusted reader and scoped evidence.
 */
export function decodeProviderPlanReads(value: unknown, path: string): readonly string[] {
  const list = array(value, path);
  if (!list.length || list.length > 16) reject("Invalid provider plan read count", path);
  const contracts = list.map((read, index) => parseSymbol(read, path + "/" + String(index)));
  if (new Set(contracts).size !== contracts.length) reject("Duplicate provider plan read", path);
  return Object.freeze(contracts.sort());
}
