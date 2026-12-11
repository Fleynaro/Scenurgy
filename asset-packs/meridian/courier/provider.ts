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
import { meridianKey, tidemarkArtifacts, tidemarkConstruction, tidemarkDesign } from "./design";
import type { TidemarkFinish } from "./design";

/** Verified class and paint; arbitrary dimensions and caller-supplied URLs are forbidden. */
interface Parameters {
  readonly design: typeof tidemarkDesign;
  readonly finish: TidemarkFinish;
}
/** The linked pack digest pins the edition and both representations. */
interface Recipe extends PreparedAsset {
  readonly parameters: Parameters;
  readonly artifacts: readonly string[];
}
/** Resolve only approved original resources of this edition. */
export interface TidemarkSource {
  read(level: 0 | 1, signal: AbortSignal): Promise<Uint8Array | undefined>;
}

/** @param value - Untrusted caller parameters. @returns Exact edition and a supported cosmetic choice. */
export function decodeTidemark(value: unknown): Parameters {
  if (
    typeof value !== "object" ||
    value === null ||
    Array.isArray(value) ||
    !("design" in value) ||
    value.design !== tidemarkDesign ||
    Object.keys(value).some((k) => k !== "design" && k !== "finish")
  ) {
    throw new ContractFault(
      "InvalidRequirement",
      "/tidemark/design",
      "Expected the exact Meridian design",
    );
  }
  const finish = "finish" in value ? value.finish : "postal";
  if (finish !== "postal" && finish !== "harbor")
    throw new ContractFault(
      "InvalidRequirement",
      "/tidemark/finish",
      "Unsupported Tidemark finish",
    );
  return { design: tidemarkDesign, finish };
}
/** @param raw - Common verified envelope. @returns Native edition after checking both artifact pins. */
export function decodeTidemarkRecipe(raw: PreparedAsset): Recipe {
  if (
    raw.recipeVersion !== 1 ||
    !("parameters" in raw) ||
    !("artifacts" in raw) ||
    !Array.isArray(raw.artifacts) ||
    raw.artifacts.length !== 2 ||
    raw.artifacts[0] !== tidemarkArtifacts[0].digest ||
    raw.artifacts[1] !== tidemarkArtifacts[1].digest
  )
    throw new ContractFault(
      "InvalidAsset",
      "/tidemark/recipe",
      "Unsupported Tidemark edition or resource",
    );
  return {
    ...raw,
    parameters: decodeTidemark(raw.parameters),
    artifacts: tidemarkArtifacts.map((a) => a.digest),
  };
}
/** @param level - Exact LOD. @param budget - Current worker grant. @param count - Required semantic parts. @returns Whether original bytes, hash copy and output fit concurrently. */
function fits(level: 0 | 1, budget: ProviderBudget, count: number): boolean {
  const a = tidemarkArtifacts[level];
  return (
    budget.bytes >= 2 * a.sourceBytes + a.geometryBytes &&
    budget.triangles >= a.triangles &&
    budget.work >= count
  );
}
/** Stateless provider for an original fixed twin-runner postal vessel. */
export class TidemarkProvider implements Provider<Parameters, Recipe, BuiltAsset> {
  /** @param pack - Verified manifest digest. @param source - Host-selected source, bound to this pack instance. */
  constructor(
    private readonly pack: string,
    private readonly source: TidemarkSource,
  ) {}
  /** @param input - Scoped planner assignment. @param control - Lifetime and observation context. @returns Portable immutable recipe, never a live mesh. */
  async prepare(
    input: ProviderInput<Parameters>,
    control: ProviderControl,
  ): Promise<ProviderResult<Recipe>> {
    control.signal.throwIfAborted();
    const construction = await tidemarkConstruction(input.params.finish);
    if (!fits(0, input.budget, construction.parts.length))
      return { kind: "Unknown", reason: "BudgetExceeded" };
    const value = await sealAssetRecipe({
      provider: meridianKey("courierModel"),
      packageDigest: this.pack,
      catalog: input.catalog,
      dependencyFingerprint: input.dependencyFingerprint,
      recipeVersion: 1,
      construction,
      parameters: input.params,
      artifacts: tidemarkArtifacts.map((a) => a.digest),
    });
    control.signal.throwIfAborted();
    return { kind: "Witness", value };
  }
  /** @param input - Resident request with verified native recipe. @param control - Cancellation and bounded OpenTelemetry seam. @returns Actual triangles only after original hash and hierarchy verification. */
  async build(
    input: BuildRequest<Recipe>,
    control: ProviderControl,
  ): Promise<ProviderResult<BuiltAsset>> {
    control.signal.throwIfAborted();
    const l = input.level,
      c = input.prepared.construction;
    if (l !== 0 && l !== 1) return { kind: "Unknown", reason: "Unsupported" };
    if (!fits(l, input.budget, c.parts.length))
      return { kind: "Unknown", reason: "BudgetExceeded" };
    const a = tidemarkArtifacts[l];
    const geometry = await importStaticGlb(
      await this.source.read(l, control.signal),
      { digest: a.digest, parts: c.parts, slots: c.slots },
      {
        bytes: a.geometryBytes,
        modelBytes: a.sourceBytes,
        triangles: a.triangles,
        signal: control.signal,
        ...(control.observe === undefined ? {} : { observe: control.observe }),
      },
    );
    control.signal.throwIfAborted();
    return {
      kind: "Witness",
      value: { schemaVersion: 1, recipe: input.prepared.digest, level: l, geometry },
    };
  }
}
