import { sealAssetRecipe } from "@scenurgy/asset-sdk";
import type {
  BuildRequest,
  BuiltAsset,
  GeometryBatch,
  PreparedAsset,
  Provider,
  ProviderBudget,
  ProviderControl,
  ProviderInput,
  ProviderResult,
} from "@scenurgy/asset-sdk";
import { ContractFault, deriveSeedDigest } from "@scenurgy/contracts";
import { construction, limits } from "./construction";
import { bridge, covers, hull, keel } from "./decks";
import { engineBank } from "./drives";
import { starKey, arclightDesign } from "./identity";
import type { Part } from "./materials";
import { Plating } from "./mesh";
import { decodeArclightParameters } from "./parameters";
import type { ArclightParameters } from "./parameters";
import { wing } from "./wings";

/** A detached, replayable shape. Buffer ownership and queue identity are deliberately absent. */
export interface ArclightRecipe extends PreparedAsset {
  /** Complete admitted exterior, including its exact design edition. */
  readonly parameters: ArclightParameters;
  /** Stable 32-bit surface-detail key. Only free panel sites may vary. */
  readonly variation: number;
}

/** @param record - SDK-validated common envelope. @returns The original complete v1 provider assignments.
 * Never upgrade incomplete saved recipes by silently selecting today's defaults.
 */
export function decodeArclightRecipe(record: PreparedAsset): ArclightRecipe {
  if (
    record.provider !== starKey("arclightCruiser") ||
    record.recipeVersion !== 1 ||
    !("variation" in record) ||
    typeof record.variation !== "number" ||
    !Number.isSafeInteger(record.variation) ||
    record.variation < 0 ||
    record.variation > 0xffffffff ||
    !("parameters" in record) ||
    !record.parameters ||
    typeof record.parameters !== "object" ||
    !("design" in record.parameters) ||
    record.parameters.design !== arclightDesign
  )
    throw new ContractFault("InvalidAsset", "/arclight/recipe", "Unsupported cruiser recipe");
  const parameters = decodeArclightParameters(record.parameters);
  if (Object.keys(record.parameters).length !== Object.keys(parameters).length)
    throw new ContractFault("InvalidAsset", "/arclight/parameters", "Incomplete cruiser recipe");
  return { ...record, parameters, variation: record.variation };
}

/** @param budget - Current independent host lease. @param level - Requested representation.
 * @returns True when both passes for all seven assemblies and the entire output fit.
 */
function fits(budget: ProviderBudget, level: number): boolean {
  const limit = limits[level];
  return (
    limit !== undefined &&
    budget.work >= 14 &&
    budget.bytes >= limit.maxBytes &&
    budget.triangles >= limit.maxTriangles
  );
}

/** Stateless, worker-local procedural exterior. The common registry owns prepare, build,
 * and validation spans. No renderer, World state, shared scratch arrays or network handles.
 */
export class ArclightBuilder implements Provider<ArclightParameters, ArclightRecipe, BuiltAsset> {
  /** @param packageDigest - Verified installation pin supplied by the host. */
  public constructor(private readonly packageDigest: string) {}

  /** @param input - Candidate dimensional assignments, seed and dependency lock.
   * @param control - Worker cancellation fence. @returns A sealed design or a classified budget stop.
   */
  public async prepare(
    input: ProviderInput<ArclightParameters>,
    control: ProviderControl,
  ): Promise<ProviderResult<ArclightRecipe>> {
    control.signal.throwIfAborted();
    if (!fits(input.budget, 0)) return { kind: "Unknown", reason: "BudgetExceeded" };
    const parameters = decodeArclightParameters(input.params);
    const digest = await deriveSeedDigest(input.seed, {
      feature: input.feature,
      providerVersion: "star-wars:arclightCruiser@1",
      purpose: "panelVariation",
      candidate: "armour",
    });
    control.signal.throwIfAborted();
    const value = await sealAssetRecipe({
      provider: starKey("arclightCruiser"),
      packageDigest: this.packageDigest,
      catalog: input.catalog,
      dependencyFingerprint: input.dependencyFingerprint,
      recipeVersion: 1,
      parameters,
      variation: Number.parseInt(digest.slice(0, 8), 16),
      construction: construction(parameters),
    });
    control.signal.throwIfAborted();
    return { kind: "Witness", value };
  }

  /** @param input - Previously verified recipe and requested detail.
   * @param control - Cancellation is checked before each bounded fabrication job.
   * @returns Fresh transferable indexed batches, or an explicit unsupported level or budget result.
   */
  public build(
    input: BuildRequest<ArclightRecipe>,
    control: ProviderControl,
  ): ProviderResult<BuiltAsset> {
    control.signal.throwIfAborted();
    const { prepared, level, budget } = input;
    if (!Number.isInteger(level) || !limits[level])
      return { kind: "Unknown", reason: "Unsupported" };
    if (!fits(budget, level)) return { kind: "Unknown", reason: "BudgetExceeded" };
    const geometry: GeometryBatch[] = [];
    /** @param part - Pickable assembly. @param emit - Its drawing pass. @param side - Mirror the port sponson. */
    function add(part: Part, emit: (m: Plating) => void, side = 1): void {
      control.signal.throwIfAborted();
      geometry.push(...new Plating(part, prepared.parameters, level, side).build(emit));
    }
    add("hull", hull);
    add(
      "portWing",
      (m) => {
        wing(m, prepared.variation);
      },
      -1,
    );
    add("starboardWing", (m) => {
      wing(m, prepared.variation);
    });
    add("hangar", covers);
    add("bridge", bridge);
    add("keel", keel);
    add("engines", engineBank);
    return {
      kind: "Witness",
      value: { schemaVersion: 1, recipe: prepared.digest, level, geometry },
    };
  }
}
