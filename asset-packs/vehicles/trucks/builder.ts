import { hashAssetRecipe, sealAssetRecipe, validatePreparedAsset } from "@scenurgy/asset-sdk";
import type {
  BuildRequest,
  BuiltAsset,
  PreparedAsset,
  Provider,
  ProviderControl,
  ProviderInput,
  ProviderResult,
} from "@scenurgy/asset-sdk";
import { ContractFault, deriveSeedDigest } from "@scenurgy/contracts";
import { Truck, Pen } from "./mesh";
import { layout } from "./layout";
import { construction, triangleLimit } from "./construction";
import { join } from "./joints";
import { chassis } from "./chassis";
import { cab } from "./cab";
import { body } from "./bodies";
import { defaults, design, key, operation, parameters } from "./parameters";
import type { TruckParameters } from "./parameters";

const type = key("Truck");
/** @param p - Validated assignment. @param variation - Stable cosmetic draw.
 * @returns Worker-only part declarations. Only the requested level ever invokes
 * their geometry closures. A trailer always uses the same body fabricator. */
export function assembly(p: TruckParameters, variation: number) {
  const units = layout(p).map((d) => new Truck(p, d, variation));
  for (const [i, unit] of units.entries()) {
    chassis(unit);
    const prev = units[i - 1];
    if (prev) join(prev, unit);
    else cab(unit);
    body(unit);
  }
  return units;
}

/** The serial and complete design pin persist across render jobs. A recipe
 * carries plain data only, including the independently checkable construction. */
export interface TruckRecipe extends PreparedAsset {
  /** Every part-affecting control is mandatory after the first admission. */
  readonly parameters: TruckParameters & { readonly design: typeof design };
  /** Unsigned 32-bit cosmetic draw, never an identifier or a placement key. */
  readonly variation: number;
}

/** @param record - Detached preparation at the worker or recovery boundary.
 * @returns Exact v1 controls, rejecting omitted assignments even if today's
 * defaults happen to match them. Reject future or foreign designs explicitly. */
export function decodeTruckRecipe(record: PreparedAsset): TruckRecipe {
  if (
    record.provider !== operation ||
    record.outputType !== type ||
    record.recipeVersion !== 1 ||
    !("parameters" in record) ||
    !record.parameters ||
    typeof record.parameters !== "object" ||
    !("design" in record.parameters) ||
    record.parameters.design !== design ||
    Object.keys(record.parameters).length !== Object.keys(defaults).length + 1 ||
    !("variation" in record) ||
    typeof record.variation !== "number" ||
    !Number.isSafeInteger(record.variation) ||
    record.variation < 0 ||
    record.variation > 0xffffffff
  )
    throw new ContractFault(
      "InvalidAsset",
      "/trucks/recipe",
      "Incomplete or incompatible truck recipe",
    );
  const p = parameters(record.parameters);
  return { ...record, parameters: { ...p, design }, variation: record.variation };
}

/** @param expected - Fresh descriptor made by this exact provider edition.
 * @param stored - Corresponding node of the SDK-checked construction.
 * @returns Exact agreement independently of JSON object key order. The
 * bounded depth of the generated tree limits recursion. Arrays are ordered
 * and the same own keys are required, including every slot and contact pose.
 * Comparing the plain nodes directly avoids canonicalising two extra copies
 * of the entire part table on every LOD switch. The full recipe hash below
 * remains mandatory, including all provider and host metadata. */
function matches(expected: unknown, stored: unknown): boolean {
  if (expected === stored) return true;
  if (
    !expected ||
    !stored ||
    typeof expected !== "object" ||
    typeof stored !== "object" ||
    Array.isArray(expected) !== Array.isArray(stored)
  )
    return false;
  const keys = Object.keys(expected);
  if (keys.length !== Object.keys(stored).length) return false;
  for (const field of keys) {
    if (
      !Object.hasOwn(stored, field) ||
      !matches(Reflect.get(expected, field), Reflect.get(stored, field))
    )
      return false;
  }
  return true;
}

/** One stateless object provider. A fresh plan and its render buffers belong
 * to exactly one invocation. There are no renderer, ECS or queue dependencies. */
export class TruckBuilder implements Provider<TruckParameters, TruckRecipe, BuiltAsset> {
  /** @param packageDigest - Manifest digest approved by the installation. */
  constructor(private readonly packageDigest: string) {}

  /** @param input - Admitted controls and ownership fence.
   * @param control - Cooperative job cancellation.
   * @returns Sealed construction or an explicit budget/unsupported outcome. */
  async prepare(
    input: ProviderInput<TruckParameters>,
    control: ProviderControl,
  ): Promise<ProviderResult<TruckRecipe>> {
    control.signal.throwIfAborted();
    if (input.outputType !== undefined && input.outputType !== type)
      return { kind: "Unknown", reason: "Unsupported" };
    if (input.budget.work < 8 || input.budget.bytes < 1 || input.budget.triangles < 1)
      return { kind: "Unknown", reason: "BudgetExceeded" };
    const p = parameters(input.params);
    // A World seed can be a 128-bit decimal string. Hash the full address
    // before reading eight hex digits to avoid aliasing through IEEE-754.
    const hash = await deriveSeedDigest(input.seed, {
      feature: input.feature,
      providerVersion: operation + "@1",
      purpose: "registrationPlate",
      candidate: "serial",
    });
    control.signal.throwIfAborted();
    const variation = Number.parseInt(hash.slice(0, 8), 16);
    const value = await sealAssetRecipe({
      provider: operation,
      outputType: type,
      packageDigest: this.packageDigest,
      catalog: input.catalog,
      dependencyFingerprint: input.dependencyFingerprint,
      recipeVersion: 1,
      parameters: { ...p, design },
      variation,
      construction: construction(assembly(p, variation)),
    });
    control.signal.throwIfAborted();
    return { kind: "Witness", value };
  }

  /** @param input - A sealed record and one requested geometry level.
   * @param control - Cooperative cancellation, also checked per part by Pen.
   * @returns Transferable buffers for that one level. Neither a changed digest
   * nor a re-sealed inconsistent part hierarchy may reach the mesh writer. */
  async build(
    input: BuildRequest<TruckRecipe>,
    control: ProviderControl,
  ): Promise<ProviderResult<BuiltAsset>> {
    control.signal.throwIfAborted();
    const { level, budget } = input;
    if (!Number.isInteger(level) || level < 0 || level > 2)
      return { kind: "Unknown", reason: "Unsupported" };
    if (budget.work < 8 || budget.bytes < 1 || budget.triangles < 1)
      return { kind: "Unknown", reason: "BudgetExceeded" };
    const prepared = decodeTruckRecipe(validatePreparedAsset(input.prepared));
    const { digest, ...record } = prepared;
    const units = assembly(record.parameters, record.variation);
    if (
      record.packageDigest !== this.packageDigest ||
      !matches(construction(units), record.construction) ||
      (await hashAssetRecipe(record)) !== digest
    )
      throw new ContractFault(
        "InvalidAsset",
        "/trucks/recipe",
        "Recipe disagrees with pinned construction",
      );
    control.signal.throwIfAborted();
    const geometry = new Pen(level, input.geometryQuality).render(units, control.signal, {
      ...budget,
      triangles: Math.min(triangleLimit(level), budget.triangles),
      bytes: Math.min(16 * 1024 * 1024, budget.bytes),
    });
    if (!geometry) return { kind: "Unknown", reason: "BudgetExceeded" };
    return { kind: "Witness", value: { schemaVersion: 1, recipe: digest, level, geometry } };
  }
}
