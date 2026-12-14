import { sealAssetRecipe } from "@scenurgy/asset-sdk";
import type {
  BuildRequest,
  BuiltAsset,
  GeometryBatch,
  PreparedAsset,
  AssetConstruction,
  ProviderBudget,
  ProviderControl,
  ProviderInput,
  ProviderResult,
} from "@scenurgy/asset-sdk";
import { ContractFault, deriveSeedDigest } from "@scenurgy/contracts";
import type { QualifiedSymbol } from "@scenurgy/contracts";
import type { Part } from "../ships/cruiser/materials";

/** Ship classes share the same SDK envelope and assembly ownership. Only a
 * design's own parameter codec may interpret its exact versioned assignments. */
interface Edition<P extends object> {
  readonly provider: QualifiedSymbol;
  readonly design: QualifiedSymbol;
  readonly path: string;
  /** Number of independently cancellable jobs when semantic children share
   * their parent's two-pass writer. Older editions have one writer per part. */
  readonly assemblyCount?: number;
  readonly decode: (source: unknown) => P;
  readonly construction: (parameters: P) => AssetConstruction;
  readonly limits: readonly { readonly maxTriangles: number; readonly maxBytes: number }[];
}

/** A detached, replayable shape. Buffer ownership and queue identity are deliberately absent. */
export interface ExteriorRecipe<P> extends PreparedAsset {
  /** Complete admitted exterior, including its exact design edition. */
  readonly parameters: P;
  /** Stable 32-bit surface-detail key. Only free panel sites may vary. */
  readonly variation: number;
}

/** @param edition - Exact class contract. @param record - SDK-validated common envelope. @returns The original complete v1 provider assignments.
 * Never upgrade incomplete saved recipes by silently selecting today's defaults.
 */
export function decodeExterior<P extends object>(
  edition: Edition<P>,
  record: PreparedAsset,
): ExteriorRecipe<P> {
  if (
    record.provider !== edition.provider ||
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
    record.parameters.design !== edition.design
  )
    throw new ContractFault(
      "InvalidAsset",
      edition.path + "/recipe",
      "Unsupported exterior recipe",
    );
  const parameters = edition.decode(record.parameters);
  if (Object.keys(record.parameters).length !== Object.keys(parameters).length)
    throw new ContractFault(
      "InvalidAsset",
      edition.path + "/parameters",
      "Incomplete exterior recipe",
    );
  return { ...record, parameters, variation: record.variation };
}

/** @param limits - The pinned geometry ceilings. @param budget - Current independent host lease. @param level - Requested representation.
 * @param assemblies - Number of two-pass work units in this edition, before charging the two passes.
 * @returns True when both passes and the entire output fit.
 */
function fits(
  limits: Edition<object>["limits"],
  budget: ProviderBudget,
  level: number,
  assemblies: number,
): boolean {
  const limit = limits[level];
  return (
    limit !== undefined &&
    budget.work >= 2 * assemblies &&
    budget.bytes >= limit.maxBytes &&
    budget.triangles >= limit.maxTriangles
  );
}

/** @param edition - Current class contract. @param packageDigest - Host-verified installation. @param input - Candidate dimensional assignments, seed and dependency lock.
 * @param control - Worker cancellation fence. @returns A sealed design or a classified budget stop.
 */
export async function prepareExterior<P extends object>(
  edition: Edition<P>,
  packageDigest: string,
  input: ProviderInput<P>,
  control: ProviderControl,
): Promise<ProviderResult<ExteriorRecipe<P>>> {
  control.signal.throwIfAborted();
  const parameters = edition.decode(input.params);
  const construction = edition.construction(parameters);
  if (!fits(edition.limits, input.budget, 0, edition.assemblyCount ?? construction.parts.length))
    return { kind: "Unknown", reason: "BudgetExceeded" };
  const digest = await deriveSeedDigest(input.seed, {
    feature: input.feature,
    providerVersion: edition.provider + "@1",
    purpose: "panelVariation",
    candidate: "armour",
  });
  control.signal.throwIfAborted();
  const value = await sealAssetRecipe({
    provider: edition.provider,
    packageDigest,
    catalog: input.catalog,
    dependencyFingerprint: input.dependencyFingerprint,
    recipeVersion: 1,
    parameters,
    variation: Number.parseInt(digest.slice(0, 8), 16),
    construction,
  });
  control.signal.throwIfAborted();
  return { kind: "Witness", value };
}

/** A two-pass writer allocates only the nonempty batches of one semantic part. */
interface Writer<M> {
  build(emit: (m: M) => void): GeometryBatch[];
}
/** Ordered fabrication jobs for the same seven exterior owners. The two
 * sponsons share an emitter, a variation key and opposite mirror transforms. */
interface Surfaces<M> {
  readonly hull: (m: M) => void;
  readonly wing: (m: M, key: number) => void;
  readonly covers: (m: M, key: number) => void;
  readonly bridge: (m: M) => void;
  readonly keel: (m: M) => void;
  readonly engineBank: (m: M) => void;
}

/** @param edition - Design and budget. @param writer - Local plating and finish policy.
 * @param surfaces - Class-specific geometry. @param input - Previously verified recipe and requested detail.
 * @param control - Cancellation is checked before each bounded fabrication job.
 * @returns Fresh transferable indexed batches, or an explicit unsupported level or budget result.
 */
export function buildExterior<P extends object, M extends Writer<M>>(
  edition: Edition<P>,
  writer: new (part: Part, p: P, level: number, side: number) => M,
  surfaces: Surfaces<M>,
  input: BuildRequest<ExteriorRecipe<P>>,
  control: ProviderControl,
): ProviderResult<BuiltAsset> {
  const { hull, wing, covers, bridge, keel, engineBank } = surfaces;
  return buildAssemblies(
    edition,
    writer,
    [
      ["hull", hull],
      ["portWing", wing, -1],
      ["starboardWing", wing],
      ["hangar", covers],
      ["bridge", bridge],
      ["keel", keel],
      ["engines", engineBank],
    ],
    input,
    control,
  );
}

type Job<M, K extends string> = readonly [
  part: K,
  draw: (m: M, variation: number, side: number) => void,
  side?: number,
];
/** @param edition - Ship edition and budgets. @param writer - Local plating class.
 * @param jobs - Ordered assembly owners. Each pass consumes one work unit per owner.
 * @param input - Verified build request. @param control - Cancellation checked between bounded jobs.
 * @returns Transferable geometry for the requested level or a classified resource stop.
 */
export function buildAssemblies<P extends object, M extends Writer<M>, K extends string>(
  edition: Edition<P>,
  writer: new (part: K, p: P, level: number, side: number) => M,
  jobs: readonly Job<M, K>[],
  input: BuildRequest<ExteriorRecipe<P>>,
  control: ProviderControl,
): ProviderResult<BuiltAsset> {
  control.signal.throwIfAborted();
  const { prepared, level, budget } = input;
  const { limits } = edition;
  if (!Number.isInteger(level) || !limits[level]) return { kind: "Unknown", reason: "Unsupported" };
  // The number of addressable slots can exceed the number of work units.
  // An edition that declares bounded jobs pays for both passes of each job.
  // Historical editions keep their per-part charge. Always cover the number
  // of writers actually scheduled, even if the edition understated its count.
  const units = Math.max(jobs.length, edition.assemblyCount ?? prepared.construction.parts.length);
  if (!fits(limits, budget, level, units)) return { kind: "Unknown", reason: "BudgetExceeded" };
  const geometry: GeometryBatch[] = [];
  for (const [part, draw, side = 1] of jobs) {
    control.signal.throwIfAborted();
    const plates = new writer(part, prepared.parameters, level, side);
    geometry.push(
      ...plates.build((m) => {
        draw(m, prepared.variation, side);
      }),
    );
  }
  return {
    kind: "Witness",
    value: { schemaVersion: 1, recipe: prepared.digest, level, geometry },
  };
}
