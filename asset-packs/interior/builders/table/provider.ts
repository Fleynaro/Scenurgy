import { ContractFault, deriveSeedDigest } from "@scenurgy/contracts";
import { sealAssetRecipe } from "@scenurgy/asset-sdk";
import type {
  BuildRequest,
  BuiltAsset,
  GeometryBatch,
  PreparedAsset,
  Provider,
  ProviderControl,
  ProviderInput,
  ProviderResult,
} from "@scenurgy/asset-sdk";
import { makeBeveledBox } from "@scenurgy/base-pack";
import { decodeTableParameters } from "./parameters";
import type { TableParameters } from "./parameters";
import { prepareTableConstruction, tableBatch } from "./descriptor";
import { interiorSymbol, tableStock } from "./stock";

/** Stable native inputs sufficient to reconstruct any authorized table representation. */
export interface TableRecipe extends PreparedAsset {
  /** Exact construction assignments from the provider schema. */ readonly parameters: TableParameters;
  /** Bounded seeded multiplier for the actual rounded edge radius. */ readonly trim: number;
}

/**
 * Canonical native parameters for the common durable recipe adapter.
 * @param record - A cached prepared recipe already checked at its shared boundary.
 * @returns Table-native preparation at the supported recipe version.
 */
export function decodeTableRecipe(record: PreparedAsset): TableRecipe {
  if (
    record.recipeVersion !== 1 ||
    !("parameters" in record) ||
    !("trim" in record) ||
    typeof record.trim !== "number" ||
    !Number.isFinite(record.trim) ||
    record.trim < 0.85 ||
    record.trim > 1.15
  )
    throw new ContractFault("InvalidAsset", "/table/recipe", "Unsupported joinery table recipe");
  return { ...record, trim: record.trim, parameters: decodeTableParameters(record.parameters) };
}

/** Stateless rectangular joinery table construction and exact materialization. */
export class JoineryTableProvider implements Provider<TableParameters, TableRecipe, BuiltAsset> {
  /** @param packageDigest - Digest of the exact installed package declaring this operation. */
  public constructor(private readonly packageDigest: string) {}

  /**
   * @param input - Checked local dimensions, family, seed and provider dependencies.
   * @param control - Worker scope for cooperative cancellation and tracing.
   * @returns An exact pinned geometry contract or an explicit bounded result.
   */
  public async prepare(
    input: ProviderInput<TableParameters>,
    control: ProviderControl,
  ): Promise<ProviderResult<TableRecipe>> {
    control.signal.throwIfAborted();
    const digest = await deriveSeedDigest(input.seed, {
      feature: input.feature,
      providerVersion: "interior:joineryTable@1",
      purpose: "stockBevel",
      candidate: "trim",
    });
    control.signal.throwIfAborted();
    // The draw varies decorative beveling without changing any hard
    // dimension, support position or top height.
    const trim = 0.85 + (Number.parseInt(digest.slice(0, 8), 16) / 0xffffffff) * 0.3;
    const stock = tableStock(input.params, trim);
    const construction = await prepareTableConstruction(stock, input.params);
    const reference = construction.lods[0];
    control.signal.throwIfAborted();
    if (reference === undefined)
      throw new Error("Table construction did not declare reference geometry");
    if (
      input.budget.work < stock.length ||
      input.budget.bytes < reference.maxBytes ||
      input.budget.triangles < reference.maxTriangles
    )
      return { kind: "Unknown", reason: "BudgetExceeded" };
    const value = await sealAssetRecipe({
      provider: interiorSymbol("joineryTable"),
      packageDigest: this.packageDigest,
      catalog: input.catalog,
      dependencyFingerprint: input.dependencyFingerprint,
      recipeVersion: 1,
      construction,
      parameters: input.params,
      trim,
    });
    control.signal.throwIfAborted();
    return { kind: "Witness", value };
  }

  /**
   * Build all real geometry in the assigned local frame. Bounds and
   * estimates are guaranteed by the same stock construction as prepare.
   * @param input - Pinned table recipe, representation level and allowed resources.
   * @param control - Lease cancellation checked between bounded solid batches.
   * @returns Owned CPU buffers with one stable semantic surface slot per batch.
   */
  public build(
    input: BuildRequest<TableRecipe>,
    control: ProviderControl,
  ): ProviderResult<BuiltAsset> {
    control.signal.throwIfAborted();
    const level = input.prepared.construction.lods[input.level];
    if (level === undefined) return { kind: "Unknown", reason: "Unsupported" };
    const stock = tableStock(input.prepared.parameters, input.prepared.trim);
    if (
      input.budget.work < stock.length ||
      input.budget.bytes < level.maxBytes ||
      input.budget.triangles < level.maxTriangles
    )
      return { kind: "Unknown", reason: "BudgetExceeded" };
    const geometry: GeometryBatch[] = [];
    for (const part of stock) {
      control.signal.throwIfAborted();
      geometry.push(makeBeveledBox(tableBatch(part, input.level)));
    }
    return {
      kind: "Witness",
      value: { schemaVersion: 1, recipe: input.prepared.digest, geometry, level: input.level },
    };
  }
}
