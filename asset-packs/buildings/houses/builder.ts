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
import { ContractFault, deriveSeedDigest } from "@scenurgy/contracts";
import { construction, survey } from "./construction";
import { mesh } from "./mesh";
import { decodeHouse, defaults, type House } from "./parameters";
import { houses, legacyHouses } from "./symbols";

/** Durable data carries every decision needed to rebuild without a second style resolution. */
export interface HouseRecipe extends PreparedAsset {
  /** No sparse assignments survive preparation. */ readonly parameters: House;
  /** Unpublished branches, job tokens and camera angle never enter this key. */ readonly variation: number;
}

/** @param record - SDK-checked envelope. @returns Exact version-one recipe on cold or live demand.
 * @param expected - Exact provider matched by the installed catalog.
 * Never fill a missing saved field with a newer default. */
export function restore(record: PreparedAsset, expected: typeof houses.provider): HouseRecipe {
  if (
    record.provider !== expected ||
    record.recipeVersion !== 1 ||
    !("variation" in record) ||
    typeof record.variation !== "number" ||
    !Number.isInteger(record.variation) ||
    record.variation < 0 ||
    record.variation > 0xffffffff ||
    !("parameters" in record) ||
    !record.parameters ||
    typeof record.parameters !== "object" ||
    Object.keys(record.parameters).length !== Object.keys(defaults).length
  )
    throw new ContractFault("InvalidAsset", "/house/recipe", "Incomplete residential recipe");
  return { ...record, parameters: decodeHouse(record.parameters), variation: record.variation };
}
const exhausted = { kind: "Unknown", reason: "BudgetExceeded" } as const;

/** Installed once per worker. No mutable geometry, placement, or World state is retained. */
export class HousesBuilder implements Provider<House, HouseRecipe, BuiltAsset> {
  /** @param packageDigest - Host-verified catalog pin, never chosen by the request.
   * @param symbols - Catalog vocabulary to seal into every recipe.
   * @param extended - Keep the original survey only for the legacy Houses 1.0 catalog. */
  constructor(
    private readonly packageDigest: string,
    private readonly extended = true,
    private readonly symbols = houses,
  ) {}
  /** @param input - Admitted local house controls and scope. @param control - Worker observation and cancellation.
   * @returns A sealed construction, a scoped placement rejection, or an explicit resource shortfall. */
  async prepare(
    input: ProviderInput<House>,
    control: ProviderControl,
  ): Promise<ProviderResult<HouseRecipe>> {
    control.signal.throwIfAborted();
    const parameters = decodeHouse(input.params);
    // The three descriptor surveys each budget five stages. Frontage relief is part of the roof and facade stage.
    if (input.budget.work < 15 || input.budget.bytes < 1 || input.budget.triangles < 1)
      return exhausted;
    const variation = await variationKey(input.seed, input.feature);
    control.signal.throwIfAborted();
    const data = construction(parameters, variation, this.extended, this.symbols);
    if (
      data.bounds.min.some((v, i) => v < (input.scope.min[i] ?? 0)) ||
      data.bounds.max.some((v, i) => v > (input.scope.max[i] ?? 0))
    )
      return {
        kind: "RejectedAssignment",
        assignment: input.feature,
        reason: "House including eaves and thresholds exceeds the supplied scope",
      };
    try {
      const value = await sealAssetRecipe({
        provider: this.symbols.provider,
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
  build(input: BuildRequest<HouseRecipe>, control: ProviderControl): ProviderResult<BuiltAsset> {
    control.signal.throwIfAborted();
    const { prepared, level, budget } = input;
    const limit = prepared.construction.lods[level];
    if (!limit || !Number.isInteger(level)) return { kind: "Unknown", reason: "Unsupported" };
    if (budget.work < 5 || budget.triangles < limit.maxTriangles || budget.bytes < limit.maxBytes)
      return exhausted;
    const d = survey(prepared.parameters, prepared.variation, level, this.extended);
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

/** @param seed - World seed. @param feature - Stable entity path.
 * @returns A 32-bit slice of the shared, versioned deterministic seed derivation. */
export async function variationKey(seed: ProviderInput<House>["seed"], feature: string) {
  const digest = await deriveSeedDigest(seed, {
    feature,
    // This identifier seeds weathering. Moving a pack must never reshuffle existing boards or panes.
    providerVersion: legacyHouses.provider + "@1",
    purpose: "condition",
    candidate: "surface",
  });
  return Number.parseInt(digest.slice(0, 8), 16);
}
