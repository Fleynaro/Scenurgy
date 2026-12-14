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
import { Ship } from "./mesh";
import { construction, limits } from "./construction";
import { hull } from "./hull";
import { house } from "./house";
import { rig } from "./rig";
import { workingDeck, boats } from "./work";
import { fitDeck, fitRoof } from "./deck";
import { type as shipType } from "./catalog";
import { defaults, design, operation, parameters } from "./parameters";
import type { ShipParameters } from "./parameters";

const type = shipType;
/** @param p - Validated assignment. @param variation - Stable cosmetic draw.
 * @returns Worker-only part declarations. Only the requested level ever invokes
 * their geometry closures. */
export function assembly(p: ShipParameters, variation: number) {
  const craft = new Ship(p, variation);
  hull(craft);
  house(craft);
  fitDeck(craft);
  fitRoof(craft);
  rig(craft);
  workingDeck(craft);
  boats(craft);
  return craft;
}

/** The cargo draw and complete design pin persist across render jobs. A recipe
 * carries plain data only, including the independently checkable construction. */
export interface ShipRecipe extends PreparedAsset {
  /** Every part-affecting control is mandatory after the first admission. */
  readonly parameters: ShipParameters & { readonly design: typeof design };
  /** Unsigned 32-bit cosmetic draw, never an identifier or a placement key. */
  readonly variation: number;
}

/** @param record - Detached preparation at the worker or recovery boundary.
 * @returns Exact v1 controls, rejecting omitted assignments even if today's
 * defaults happen to match them. Reject future or foreign designs explicitly. */
export function decodeShipRecipe(record: PreparedAsset): ShipRecipe {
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
      "/ship/recipe",
      "Incomplete or incompatible ship recipe",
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
export class ShipBuilder implements Provider<ShipParameters, ShipRecipe, BuiltAsset> {
  /** @param packageDigest - Manifest digest approved by the installation. */
  constructor(private readonly packageDigest: string) {}

  /** @param input - Admitted controls and ownership fence.
   * @param control - Cooperative job cancellation.
   * @returns Sealed construction or an explicit budget/unsupported outcome. */
  async prepare(
    input: ProviderInput<ShipParameters>,
    control: ProviderControl,
  ): Promise<ProviderResult<ShipRecipe>> {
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
      purpose: "cargo",
      candidate: "finish",
    });
    control.signal.throwIfAborted();
    const variation = Number.parseInt(hash.slice(0, 8), 16);
    // Metadata and mesh storage have different budgets. Multiple hulls
    // combined with dense container stacks can exceed canonical
    // input limits even if the selected mesh would fit. Keep that outcome
    // separate from malformed input and never drop a requested component.
    try {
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
      validatePreparedAsset(value);
      return { kind: "Witness", value };
    } catch (error) {
      if (error instanceof ContractFault && error.code === "BudgetExceeded")
        return { kind: "Unknown", reason: "BudgetExceeded" };
      throw error;
    }
  }

  /** @param input - A sealed record and one requested geometry level.
   * @param control - Cooperative cancellation, also checked per part by the panel writer.
   * @returns Transferable buffers for that one level. Neither a changed digest
   * nor a re-sealed inconsistent part hierarchy may reach the mesh writer. */
  async build(
    input: BuildRequest<ShipRecipe>,
    control: ProviderControl,
  ): Promise<ProviderResult<BuiltAsset>> {
    control.signal.throwIfAborted();
    const { level, budget } = input;
    if (!Number.isInteger(level) || level < 0 || level > 2)
      return { kind: "Unknown", reason: "Unsupported" };
    if (budget.work < 8 || budget.bytes < 1 || budget.triangles < 1)
      return { kind: "Unknown", reason: "BudgetExceeded" };
    const prepared = decodeShipRecipe(validatePreparedAsset(input.prepared));
    const { digest, ...record } = prepared;
    const craft = assembly(record.parameters, record.variation);
    if (
      record.packageDigest !== this.packageDigest ||
      !matches(construction(craft), record.construction) ||
      (await hashAssetRecipe(record)) !== digest
    )
      throw new ContractFault(
        "InvalidAsset",
        "/ship/recipe",
        "Recipe disagrees with pinned construction",
      );
    control.signal.throwIfAborted();
    const geometry = craft.render(
      level,
      control.signal,
      {
        ...budget,
        triangles: Math.min(limits(level).triangles, budget.triangles),
        bytes: Math.min(limits(level).bytes, budget.bytes),
      },
      input.geometryQuality,
    );
    if (!geometry) return { kind: "Unknown", reason: "BudgetExceeded" };
    return { kind: "Witness", value: { schemaVersion: 1, recipe: digest, level, geometry } };
  }
}
