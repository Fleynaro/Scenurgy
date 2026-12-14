import { information } from "./information";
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
import { Bus, Pen } from "./mesh";
import { layout } from "./layout";
import { construction, triangleLimit } from "./construction";
import { join } from "./joints";
import { running } from "./running";
import { ends } from "./ends";
import { sides } from "./sides";
import { interior } from "./interior";
import { roof } from "./roof";
import { defaults, design, key, operation, parameters } from "./parameters";
import type { BusParameters } from "./parameters";

const type = key("Bus");
/** @param p - Validated assignment. @param variation - Stable cosmetic draw.
 * @returns Worker-only part declarations. Only the requested level ever invokes
 * their geometry closures. End modules own exposed faces only. */
export function assembly(p: BusParameters, variation: number) {
  const units = layout(p).map((d) => new Bus(p, d, variation));
  for (const [i, unit] of units.entries()) {
    running(unit);
    const prev = units[i - 1];
    if (prev) join(prev, unit);
    ends(unit);
    sides(unit);
    information(unit);
    interior(unit);
    roof(unit);
  }
  return units;
}

/** The serial and complete design pin persist across render jobs. A recipe
 * carries plain data only, including the independently checkable construction. */
export interface BusRecipe extends PreparedAsset {
  /** Every part-affecting control is mandatory after the first admission. */
  readonly parameters: BusParameters & { readonly design: typeof design };
  /** Unsigned 32-bit cosmetic draw, never an identifier or a placement key. */
  readonly variation: number;
}

/** @param record - Detached preparation at the worker or recovery boundary.
 * @returns Exact v1 controls, rejecting omitted assignments even if today's
 * defaults happen to match them. Reject future or foreign designs explicitly. */
export function decodeBusRecipe(record: PreparedAsset): BusRecipe {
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
      "/buses/recipe",
      "Incomplete or incompatible bus recipe",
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
export class BusBuilder implements Provider<BusParameters, BusRecipe, BuiltAsset> {
  /** @param packageDigest - Manifest digest approved by the installation. */
  constructor(private readonly packageDigest: string) {}

  /** @param input - Admitted controls and ownership fence.
   * @param control - Cooperative job cancellation.
   * @returns Sealed construction or an explicit budget/unsupported outcome. */
  async prepare(
    input: ProviderInput<BusParameters>,
    control: ProviderControl,
  ): Promise<ProviderResult<BusRecipe>> {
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
    const inventory = construction(assembly(p, variation));
    // Prices are shared with the SDK. Extremely dense compositions can
    // exceed the inventory or reference budget even with an affordable
    // mesh. Refuse before hashing or allocating typed arrays.
    const { slots, parts, colliders, attachments, supports, lods } = inventory;
    if (
      slots.length +
        parts.length +
        colliders.length +
        attachments.length +
        supports.length +
        lods.length >
        8192 ||
      lods.reduce((sum, level) => sum + level.exactParts.length + 2 * level.ports.length, 0) > 8192
    )
      return { kind: "Unknown", reason: "BudgetExceeded" };
    const value = await sealAssetRecipe({
      provider: operation,
      outputType: type,
      packageDigest: this.packageDigest,
      catalog: input.catalog,
      dependencyFingerprint: input.dependencyFingerprint,
      recipeVersion: 1,
      parameters: { ...p, design },
      variation,
      construction: inventory,
    });
    control.signal.throwIfAborted();
    return { kind: "Witness", value };
  }

  /** @param input - A sealed record and one requested geometry level.
   * @param control - Cooperative cancellation, also checked per part by Pen.
   * @returns Transferable buffers for that one level. Neither a changed digest
   * nor a re-sealed inconsistent part hierarchy may reach the mesh writer. */
  async build(
    input: BuildRequest<BusRecipe>,
    control: ProviderControl,
  ): Promise<ProviderResult<BuiltAsset>> {
    control.signal.throwIfAborted();
    const { level, budget } = input;
    if (!Number.isInteger(level) || level < 0 || level > 2)
      return { kind: "Unknown", reason: "Unsupported" };
    if (budget.work < 8 || budget.bytes < 1 || budget.triangles < 1)
      return { kind: "Unknown", reason: "BudgetExceeded" };
    const prepared = decodeBusRecipe(validatePreparedAsset(input.prepared));
    const { digest, ...record } = prepared;
    const units = assembly(record.parameters, record.variation);
    if (
      record.packageDigest !== this.packageDigest ||
      !matches(construction(units), record.construction) ||
      (await hashAssetRecipe(record)) !== digest
    )
      throw new ContractFault(
        "InvalidAsset",
        "/buses/recipe",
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
