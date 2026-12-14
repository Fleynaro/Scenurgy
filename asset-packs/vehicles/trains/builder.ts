import { hashAssetRecipe, sealAssetRecipe, validatePreparedAsset } from "@scenurgy/asset-sdk";
import type {
  BuildRequest,
  BuiltAsset,
  PreparedAsset,
  Provider,
  ProviderInput,
  ProviderResult,
  ProviderControl,
} from "@scenurgy/asset-sdk";
import { ContractFault, deriveSeedDigest } from "@scenurgy/contracts";
import { planTrain, type TrainRequest } from "./formation";
import { design, key, operation, parameters, reject } from "./parameters";
import { fabricate } from "./fabrication";
import { construction } from "./construction";
import { Pen } from "./mesh";

const type = key("Train");
/** A single addressable demand in a common parent, including the source
 * path and orders. A stale neighbour cannot silently change the bellows. */
export type Demand = TrainRequest & { readonly member?: number };
/** @param raw - Registry input or restored pins. @returns Full normalized
 * control grid plus the independent car address. planTrain revalidates
 * nested overrides and geometric feasibility before fabrication. */
export function demand(raw: unknown) {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) reject("request");
  const { groups, path, member = 0, ...pins } = raw as Demand;
  if (!Number.isSafeInteger(member) || member < 0 || member >= 64) reject("member");
  return {
    ...parameters(pins),
    design,
    member,
    ...(groups === undefined ? {} : { groups }),
    ...(path === undefined ? {} : { path }),
  };
}
type Assignment = ReturnType<typeof demand>;
/** One sealed car asset. Requesting a different level does not change the
 * request, the contacts, parent-relative identities or the recipe hash. */
export interface TrainRecipe extends PreparedAsset {
  readonly parameters: Assignment;
  readonly variation: number;
}
/** @param record - Detached SDK envelope. @returns Provider-specific sealed data. */
export function decodeTrainRecipe(record: PreparedAsset): TrainRecipe {
  if (
    record.provider !== operation ||
    record.outputType !== type ||
    record.recipeVersion !== 1 ||
    !("parameters" in record) ||
    !("variation" in record) ||
    typeof record.variation !== "number" ||
    !Number.isSafeInteger(record.variation) ||
    record.variation < 0 ||
    record.variation > 0xffffffff
  )
    throw new ContractFault("InvalidAsset", "/trains/recipe", "Invalid railway recipe");
  const p = demand(record.parameters);
  if (
    !record.parameters ||
    typeof record.parameters !== "object" ||
    Object.keys(record.parameters).length !== Object.keys(p).length
  )
    throw new ContractFault("InvalidAsset", "/trains/recipe", "Incomplete train controls");
  return { ...record, parameters: p, variation: record.variation };
}
/** @param p - Full order. @param variation - Paint chip phase.
 * @returns One section of the formation. Rebuild the layout on restore
 * rather than trusting a caller-supplied transform or collider. */
export function assembly(p: Assignment, variation: number, interactive = false) {
  const { member: index, ...request } = p;
  const member = planTrain(request)[index];
  if (!member) reject("member");
  return fabricate(member, variation, interactive);
}
/** One stateless provider. Keeping the car as the residency unit prevents
 * a hundred thousand fine surfaces from becoming one giant durable recipe. */
export class TrainBuilder implements Provider<Assignment, TrainRecipe, BuiltAsset> {
  /** @param packageDigest - Catalog-verified package pin. */
  constructor(
    private readonly packageDigest: string,
    /** Extra movable parts belong to the transient Models recipe only. */
    private readonly interactive = false,
  ) {}
  /** @param input - Exact worker request. @param control - Job cancellation.
   * @returns A pinned construction without tessellating any level. */
  async prepare(
    input: ProviderInput<Assignment>,
    control: ProviderControl,
  ): Promise<ProviderResult<TrainRecipe>> {
    control.signal.throwIfAborted();
    if (input.outputType !== undefined && input.outputType !== type)
      return { kind: "Unknown", reason: "Unsupported" };
    if (input.budget.work < 8 || input.budget.bytes < 1 || input.budget.triangles < 1)
      return { kind: "Unknown", reason: "BudgetExceeded" };
    const p = demand(input.params);
    const hash = await deriveSeedDigest(input.seed, {
      feature: input.feature,
      providerVersion: operation + "@1",
      purpose: "railPaint",
      candidate: "chipping",
    });
    const variation = Number.parseInt(hash.slice(0, 8), 16);
    control.signal.throwIfAborted();
    const value = await sealAssetRecipe({
      provider: operation,
      outputType: type,
      packageDigest: this.packageDigest,
      catalog: input.catalog,
      dependencyFingerprint: input.dependencyFingerprint,
      recipeVersion: 1,
      parameters: p,
      variation,
      construction: construction(assembly(p, variation, this.interactive)),
    });
    control.signal.throwIfAborted();
    return { kind: "Witness", value };
  }
  /** @param input - Previously sealed member and requested residency level.
   * @param control - Cooperative abort signal. @returns One set of measured
   * worker-owned buffers or an explicit resource refusal, never a cheaper LOD. */
  async build(
    input: BuildRequest<TrainRecipe>,
    control: ProviderControl,
  ): Promise<ProviderResult<BuiltAsset>> {
    control.signal.throwIfAborted();
    const { level, budget } = input;
    if (![0, 1, 2].includes(level)) return { kind: "Unknown", reason: "Unsupported" };
    if (budget.work < 8 || budget.bytes < 1 || budget.triangles < 1)
      return { kind: "Unknown", reason: "BudgetExceeded" };
    const { digest, ...record } = decodeTrainRecipe(validatePreparedAsset(input.prepared));
    const parts = assembly(record.parameters, record.variation, this.interactive);
    const expected = construction(parts),
      lease = expected.lods[level];
    if (
      !lease ||
      record.packageDigest !== this.packageDigest ||
      (await hashAssetRecipe(record)) !== digest ||
      (await hashAssetRecipe({ ...record, construction: expected })) !== digest
    )
      throw new ContractFault(
        "InvalidAsset",
        "/trains/recipe",
        "Rail vehicle differs from pinned construction",
      );
    const geometry = new Pen(level, input.geometryQuality).render(parts, control.signal, {
      ...budget,
      bytes: Math.min(lease.maxBytes, budget.bytes),
      triangles: Math.min(lease.maxTriangles, budget.triangles),
    });
    if (!geometry) return { kind: "Unknown", reason: "BudgetExceeded" };
    return { kind: "Witness", value: { schemaVersion: 1, recipe: digest, level, geometry } };
  }
}
