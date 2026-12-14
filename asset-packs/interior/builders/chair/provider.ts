import { sealAssetRecipe } from "@scenurgy/asset-sdk";
import type {
  BuiltAsset,
  BuildRequest,
  GeometryBatch,
  PreparedAsset,
  Provider,
  ProviderControl,
  ProviderInput,
  ProviderResult,
} from "@scenurgy/asset-sdk";
import { makeBeveledBox } from "@scenurgy/base-pack";
import { ContractFault, deriveSeedDigest } from "@scenurgy/contracts";
import { chairBatch, chairDescriptor } from "./descriptor";
import { decodeChairParameters } from "./parameters";
import type { ChairParameters } from "./parameters";
import { chairStock, interior } from "./stock";

/** Durable recipe for this operation, independent of the chosen render level. */
export interface ChairRecipe extends PreparedAsset {
  /** Explicit coherent shape parameters approved for this construction. */ readonly parameters: ChairParameters;
  /** Reproducible near-level bevel multiplier within the approved trim range. */ readonly trim: number;
}

/** @param recipe - Pinned prepared data. @returns Chair-specific values validated before rematerialization. */
export function decodeChairRecipe(recipe: PreparedAsset): ChairRecipe {
  if (
    recipe.recipeVersion !== 1 ||
    !("parameters" in recipe) ||
    !("trim" in recipe) ||
    typeof recipe.trim !== "number" ||
    !Number.isFinite(recipe.trim) ||
    recipe.trim < 0.85 ||
    recipe.trim > 1.15
  )
    throw new ContractFault(
      "InvalidAsset",
      "/chair/recipe",
      "Unknown chair recipe version or trim",
    );
  return { ...recipe, parameters: decodeChairParameters(recipe.parameters), trim: recipe.trim };
}

/** Stateless provider of ordinary joinery chairs, with material and upper-structure variants. */
export class JoineryChairProvider implements Provider<ChairParameters, ChairRecipe, BuiltAsset> {
  /** @param packageDigest - Exact manifest pin installed by the composition root. */
  public constructor(private readonly packageDigest: string) {}

  /**
   * @param input - Assigned local dimensions and bounded dependency context.
   * @param control - Cooperative cancellation and diagnostics.
   * @returns Pinned construction with physical recipes and two render levels, or a classified resource stop.
   */
  public async prepare(
    input: ProviderInput<ChairParameters>,
    control: ProviderControl,
  ): Promise<ProviderResult<ChairRecipe>> {
    control.signal.throwIfAborted();
    const digest = await deriveSeedDigest(input.seed, {
      feature: input.feature,
      providerVersion: "interior:joineryChair@1",
      purpose: "stockBevel",
      candidate: "trim",
    });
    control.signal.throwIfAborted();
    // Independent keyed trim variation cannot alter assigned seat and frame
    // dimensions or depend on a worker, branch, ordinal or writer epoch.
    const trim = 0.85 + (Number.parseInt(digest.slice(0, 8), 16) / 0xffffffff) * 0.3;
    const stock = chairStock(input.params, trim);
    const construction = await chairDescriptor(stock, input.params);
    control.signal.throwIfAborted();
    const reference = construction.lods[0];
    if (reference === undefined) throw new Error("Joinery chair requires a reference level");
    if (
      input.budget.work < stock.length ||
      input.budget.triangles < reference.maxTriangles ||
      input.budget.bytes < reference.maxBytes
    )
      return { kind: "Unknown", reason: "BudgetExceeded" };
    const value = await sealAssetRecipe({
      provider: interior("joineryChair"),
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
   * @param input - Exact pinned recipe and selected valid level.
   * @param control - Worker-local cancellation boundary checked between pieces.
   * @returns Owned CPU buffers for each actual part, or a supported budget/level stop.
   */
  public build(
    input: BuildRequest<ChairRecipe>,
    control: ProviderControl,
  ): ProviderResult<BuiltAsset> {
    control.signal.throwIfAborted();
    const level = input.prepared.construction.lods[input.level];
    if (level === undefined) return { kind: "Unknown", reason: "Unsupported" };
    const stock = chairStock(input.prepared.parameters, input.prepared.trim);
    if (
      input.budget.work < stock.length ||
      input.budget.triangles < level.maxTriangles ||
      input.budget.bytes < level.maxBytes
    )
      return { kind: "Unknown", reason: "BudgetExceeded" };
    const geometry: GeometryBatch[] = [];
    for (const member of stock) {
      // The per-piece shape is bounded, so cancellation between pieces is a
      // stable granularity independent of the user's nearby scene size.
      control.signal.throwIfAborted();
      geometry.push(makeBeveledBox(chairBatch(member, input.level)));
    }
    return {
      kind: "Witness",
      value: { schemaVersion: 1, recipe: input.prepared.digest, level: input.level, geometry },
    };
  }
}
