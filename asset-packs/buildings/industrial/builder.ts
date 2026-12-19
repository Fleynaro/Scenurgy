import { sealAssetRecipe, validatePreparedAsset } from "@scenurgy/asset-sdk";
import type {
  BuildRequest,
  BuiltAsset,
  PreparedAsset,
  Provider,
  ProviderControl,
  ProviderInput,
  ProviderResult,
} from "@scenurgy/asset-sdk";
import { ContractFault, parseSymbol } from "@scenurgy/contracts";
import { construction } from "./construction";
import { survey } from "./survey";
import { variationKey } from "./variation";
import { mesh } from "../houses/mesh";
import { decodeIndustrial, defaults, type Industrial } from "./parameters";
export const industrialProvider = parseSymbol("buildings:industrial", "/industrial");

/** Durable data carries every decision needed to rebuild without a second style resolution. */
export interface IndustrialRecipe extends PreparedAsset {
  /** No sparse assignments survive preparation. */ readonly parameters: Industrial;
  /** Unpublished branches, job tokens and camera angle never enter this key. */ readonly variation: number;
}

/** @param record - SDK-checked envelope. @returns Exact version-one recipe on cold or live demand.
 * @param expected - Exact provider matched by the installed catalog.
 * Never fill a missing saved field with a newer default. */
export function restore(
  record: PreparedAsset,
  expected: typeof industrialProvider,
): IndustrialRecipe {
  const params = "parameters" in record ? record.parameters : undefined;
  if (
    record.provider !== expected ||
    record.recipeVersion !== 1 ||
    !("variation" in record) ||
    typeof record.variation !== "number" ||
    !Number.isInteger(record.variation) ||
    record.variation < 0 ||
    record.variation > 0xffffffff ||
    !params ||
    typeof params !== "object" ||
    Object.keys(defaults).some((key) => !Object.hasOwn(params, key))
  )
    throw new ContractFault("InvalidAsset", "/industrial/recipe", "Incomplete industrial recipe");
  return {
    ...record,
    parameters: decodeIndustrial(params),
    variation: record.variation,
  };
}
const exhausted = { kind: "Unknown", reason: "BudgetExceeded" } as const;

/** Installed once per worker. No mutable geometry, placement, or World state is retained. */
export class IndustrialBuilder implements Provider<Industrial, IndustrialRecipe, BuiltAsset> {
  /** @param packageDigest - Host-verified catalog pin, never chosen by the request.
   * The provider has no session state, so one worker can use it for multiple jobs. */
  constructor(private readonly packageDigest: string) {}
  /** @param input - Admitted local industrial controls and scope. @param control - Worker observation and cancellation.
   * @returns A sealed construction, a scoped placement rejection, or an explicit resource shortfall. */
  async prepare(
    input: ProviderInput<Industrial>,
    control: ProviderControl,
  ): Promise<ProviderResult<IndustrialRecipe>> {
    control.signal.throwIfAborted();
    const parameters = decodeIndustrial(input.params);
    // The three descriptor surveys each budget five stages. Each schedule includes the hall, envelope, roof, access and service yard.
    if (input.budget.work < 15 || input.budget.bytes < 1 || input.budget.triangles < 1)
      return exhausted;
    const variation = await variationKey(input.seed, input.feature);
    control.signal.throwIfAborted();
    try {
      const data = construction(parameters, variation, control.signal);
      if (
        data.bounds.min.some((v, i) => v < (input.scope.min[i] ?? 0)) ||
        data.bounds.max.some((v, i) => v > (input.scope.max[i] ?? 0))
      )
        return {
          kind: "RejectedAssignment",
          assignment: input.feature,
          reason: "Industrial including eaves and thresholds exceeds the supplied scope",
        };
      // Check the record limit before cloning and hashing large static contact tables.
      if (
        data.parts.length +
          data.slots.length +
          data.colliders.length +
          data.attachments.length +
          data.supports.length +
          data.lods.length >
        8192
      )
        return exhausted;
      const value = await sealAssetRecipe({
        provider: industrialProvider,
        recipeVersion: 1,
        parameters,
        variation,
        construction: data,
        packageDigest: this.packageDigest,
        catalog: input.catalog,
        dependencyFingerprint: input.dependencyFingerprint,
      });
      control.signal.throwIfAborted();
      validatePreparedAsset(value, control.observe ? { observe: control.observe } : {});
      return { kind: "Witness", value };
    } catch (e) {
      if (e instanceof ContractFault && e.code === "BudgetExceeded") return exhausted;
      throw e;
    }
  }
  /** @param input - Frozen recipe and resident level. @param control - Caller-owned job fence.
   * @returns Fresh, transferable buffers only for the requested level. The original collider
   * and aperture records are never replaced by the current display representation. */
  build(
    input: BuildRequest<IndustrialRecipe>,
    control: ProviderControl,
  ): ProviderResult<BuiltAsset> {
    control.signal.throwIfAborted();
    const { prepared, level, budget } = input;
    const limit = prepared.construction.lods[level];
    if (!limit || !Number.isInteger(level)) return { kind: "Unknown", reason: "Unsupported" };
    if (budget.work < 5 || budget.triangles < limit.maxTriangles || budget.bytes < limit.maxBytes)
      return exhausted;
    const { d } = survey(prepared.parameters, prepared.variation, level, 0, control.signal);
    return {
      kind: "Witness",
      value: {
        schemaVersion: 1,
        level,
        recipe: prepared.digest,
        geometry: mesh(d, control.signal),
      },
    };
  }
}
