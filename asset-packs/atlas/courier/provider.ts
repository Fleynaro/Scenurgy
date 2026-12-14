import { importStaticGlb } from "@scenurgy/asset-runtime";
import { sealAssetRecipe } from "@scenurgy/asset-sdk";
import type {
  BuildRequest,
  BuiltAsset,
  PreparedAsset,
  Provider,
  ProviderBudget,
  ProviderControl,
  ProviderInput,
  ProviderResult,
} from "@scenurgy/asset-sdk";
import { ContractFault } from "@scenurgy/contracts";
import { atlasKey, kestrelArtifacts, kestrelConstruction, kestrelDesign } from "./design";
import type { KestrelLivery } from "./design";

/** Explicit hard identity and cosmetic assignment for the authored model. */
export interface KestrelParameters {
  /** Exact design eligible under the declared setting. */ readonly design: typeof kestrelDesign;
  /** Selected finish under that design's approved livery set. */ readonly livery: KestrelLivery;
}

/** Durable authored asset recipe independent of any particular mesh lease. */
export interface KestrelRecipe extends PreparedAsset {
  /** Immutable selected class identity and cosmetic finish. */ readonly parameters: KestrelParameters;
  /** Exact approved original artifact for each LOD, ordered finest first. */ readonly artifacts: readonly [
    string,
    string,
  ];
}

/** Load an original model declared by the linked Atlas package. */
export interface KestrelArtifactSource {
  /** @param level - Approved source geometry level. @param signal - Worker request lifetime. @returns Raw original bytes or absent dependency. */
  read(level: 0 | 1, signal: AbortSignal): Promise<Uint8Array | undefined>;
}

/** @param raw - Canonical shared solver assignments. @returns The one exact class and its authorized cosmetic variant. */
export function decodeKestrelParameters(raw: unknown): KestrelParameters {
  if (typeof raw !== "object" || raw === null || Array.isArray(raw))
    throw new ContractFault(
      "InvalidRequirement",
      "/kestrel",
      "Expected exact authored assignments",
    );
  const fields = raw as Readonly<Record<string, unknown>>;
  if (
    Object.keys(fields).some((field) => field !== "design" && field !== "livery") ||
    fields.design !== kestrelDesign
  )
    throw new ContractFault(
      "InvalidRequirement",
      "/kestrel/design",
      "Kestrel requires its approved design identity and supported variant dimensions",
    );
  const livery = Object.hasOwn(fields, "livery") ? fields.livery : "survey";
  if (livery !== "survey" && livery !== "rescue")
    throw new ContractFault(
      "InvalidRequirement",
      "/kestrel/livery",
      "Unknown approved Kestrel livery",
    );
  return { design: kestrelDesign, livery };
}

/** @param raw - Validated common recipe. @returns Exact native Atlas recipe or a classified incompatible pin. */
export function decodeKestrelRecipe(raw: PreparedAsset): KestrelRecipe {
  if (
    raw.recipeVersion !== 1 ||
    !("parameters" in raw) ||
    !("artifacts" in raw) ||
    !Array.isArray(raw.artifacts) ||
    raw.artifacts.length !== 2 ||
    raw.artifacts[0] !== kestrelArtifacts[0].digest ||
    raw.artifacts[1] !== kestrelArtifacts[1].digest
  )
    throw new ContractFault(
      "InvalidAsset",
      "/kestrel/recipe",
      "Kestrel recipe uses an unsupported model edition or representation",
    );
  return {
    ...raw,
    parameters: decodeKestrelParameters(raw.parameters),
    artifacts: [kestrelArtifacts[0].digest, kestrelArtifacts[1].digest],
  };
}

/**
 * @param artifact - Exact original and decoded byte counts for this representation.
 * @param budget - Worker allowance for buffers, triangles and parts.
 * @param parts - Number of approved model parts.
 * @returns Whether the worker can retain the downloaded bytes, verification copy and emitted buffers together.
 */
function withinBudget(
  artifact: (typeof kestrelArtifacts)[number],
  budget: ProviderBudget,
  parts: number,
): boolean {
  return (
    parts <= budget.work &&
    2 * artifact.sourceBytes + artifact.geometryBytes <= budget.bytes &&
    artifact.triangles <= budget.triangles
  );
}

/** Original fixed Kestrel design with approved material-only variants. */
export class AtlasCourierProvider
  implements Provider<KestrelParameters, KestrelRecipe, BuiltAsset>
{
  /**
   * @param packageDigest - Exact manifest owned by the trusted pack installation.
   * @param source - Host-authorized immutable artifact provider for this worker.
   */
  public constructor(
    private readonly packageDigest: string,
    private readonly source: KestrelArtifactSource,
  ) {}

  /**
   * @param input - Exact class/livery and scoped planning dependencies.
   * @param control - Worker cancellation and trace scope.
   * @returns Immutable static body, placements and exact LOD pins, or a resource stop.
   */
  public async prepare(
    input: ProviderInput<KestrelParameters>,
    control: ProviderControl,
  ): Promise<ProviderResult<KestrelRecipe>> {
    control.signal.throwIfAborted();
    const construction = await kestrelConstruction(input.params.livery);
    control.signal.throwIfAborted();
    if (!withinBudget(kestrelArtifacts[0], input.budget, construction.parts.length))
      return { kind: "Unknown", reason: "BudgetExceeded" };
    // The original model's geometry is fixed. Session or seed differences
    // may change planning choices but cannot reroll this class silhouette.
    const value = await sealAssetRecipe({
      provider: atlasKey("courierModel"),
      packageDigest: this.packageDigest,
      catalog: input.catalog,
      dependencyFingerprint: input.dependencyFingerprint,
      recipeVersion: 1,
      construction,
      parameters: input.params,
      artifacts: [kestrelArtifacts[0].digest, kestrelArtifacts[1].digest] as const,
    });
    control.signal.throwIfAborted();
    return { kind: "Witness", value };
  }

  /**
   * @param input - Checked committed recipe and selected visual representation.
   * @param control - Worker lease for artifact acquisition and part import.
   * @returns Actual approved triangles with source-frame transforms verified.
   */
  public async build(
    input: BuildRequest<KestrelRecipe>,
    control: ProviderControl,
  ): Promise<ProviderResult<BuiltAsset>> {
    control.signal.throwIfAborted();
    const level = input.level;
    if (level !== 0 && level !== 1) return { kind: "Unknown", reason: "Unsupported" };
    const asset = kestrelArtifacts[level];
    if (!withinBudget(asset, input.budget, input.prepared.construction.parts.length))
      return { kind: "Unknown", reason: "BudgetExceeded" };
    const bytes = await this.source.read(level, control.signal);
    const geometry = await importStaticGlb(
      bytes,
      {
        digest: input.prepared.artifacts[level],
        parts: input.prepared.construction.parts,
        slots: input.prepared.construction.slots,
      },
      {
        bytes: asset.geometryBytes,
        modelBytes: asset.sourceBytes,
        triangles: asset.triangles,
        signal: control.signal,
        ...(control.observe === undefined ? {} : { observe: control.observe }),
      },
    );
    control.signal.throwIfAborted();
    return {
      kind: "Witness",
      value: { schemaVersion: 1, recipe: input.prepared.digest, level, geometry },
    };
  }
}
