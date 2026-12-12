import { array, record, reject, text } from "../admission/decode";
import { ContractFault } from "../values/fault";
import { parseLocalId, parseSymbol } from "../values/identity";

/** A finite string input accepted by one exact output of the declaring operation.
 * It informs planning only. The provider codec and output verifier remain authoritative. */
export interface ProviderParameterChoice {
  /** Concrete type listed in the same provider's outputs. */
  readonly outputType: string;
  /** Exact key the provider accepts, not a semantic operation or recipe path. */
  readonly parameter: string;
  /** Opaque values passed as-is, with no asset-specific translation by the catalog. */
  readonly values: readonly string[];
}

const limit = 64;

/** @param value - Optional declaration carried by verified manifest bytes or direct trusted data.
 * @param outputs - Exact types actually exported by this provider. Subtypes are not inherited here.
 * @param path - Original declaration location. @returns Frozen, canonical domain rows. */
export function decodeProviderParameterChoices(
  value: unknown,
  outputs: readonly string[] | undefined,
  path: string,
): readonly ProviderParameterChoice[] {
  const rows = array(value, path);
  if (rows.length === 0) reject("Expected at least one finite provider input choice", path);
  if (rows.length > limit)
    throw new ContractFault("BudgetExceeded", path, "Too many provider input choices");
  const seen = new Set<string>();
  const normalized = rows.map((row, i) => {
    const at = path + "/" + String(i);
    const item = record(row, at, ["outputType", "parameter", "values"]);
    const outputType = parseSymbol(item.outputType, at + "/outputType");
    const parameter = parseLocalId(item.parameter, at + "/parameter");
    if (!outputs?.includes(outputType)) reject("Choice requires an exact provider output", at);
    const key = outputType + "/" + parameter;
    if (seen.has(key)) reject("Duplicate provider input choice", at);
    seen.add(key);
    const source = array(item.values, at + "/values");
    if (source.length === 0) reject("Expected at least one input value", at + "/values");
    if (source.length > limit)
      throw new ContractFault("BudgetExceeded", at + "/values", "Too many provider input values");
    const values = source.map((raw, j) => {
      const location = at + "/values/" + String(j);
      const token = text(raw, location);
      if (!token.trim() || token.length > 128)
        reject("Expected a nonempty bounded value", location);
      return token;
    });
    if (new Set(values).size !== values.length) reject("Duplicate input value", at + "/values");
    return {
      key,
      row: Object.freeze({ outputType, parameter, values: Object.freeze(values.sort()) }),
    };
  });
  normalized.sort((a, b) => (a.key === b.key ? 0 : a.key < b.key ? -1 : 1));
  return Object.freeze(normalized.map(({ row }) => row));
}
