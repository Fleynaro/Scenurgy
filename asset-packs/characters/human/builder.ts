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
import { canonicalJson, ContractFault } from "@scenurgy/contracts";
import { construction, draft, limits } from "./construction";
import { proportions } from "./base/edition";
import { motion } from "./motion";
import { defaults, operation, outputType, parameters, type Human } from "./parameters";

/** The durable recipe holds neutral proportions and a fixed local inventory.
 * Neither animation time nor a Babylon object is a durable fact here. */
export interface HumanRecipe extends PreparedAsset {
  /** Fully populated, with no implicit defaults at recovery time. */ readonly parameters: Human;
}

/** @param record - Descriptor at a cold restore or worker boundary.
 * @returns A complete assignment from this edition. Refuse fields dropped
 * from a saved recipe rather than using potentially different new defaults. */
export function decodeHuman(record: PreparedAsset): HumanRecipe {
  if (
    record.provider !== operation ||
    record.outputType !== outputType ||
    record.recipeVersion !== 1 ||
    !("parameters" in record) ||
    !record.parameters ||
    typeof record.parameters !== "object" ||
    Object.keys(record.parameters).length !== Object.keys(defaults).length
  )
    throw new ContractFault(
      "InvalidAsset",
      "/characters/recipe",
      "Incomplete or incompatible human recipe",
    );
  return { ...record, parameters: parameters(record.parameters) };
}

/** One worker-local provider for all supported figures. No preset lookup,
 * mutable mesh cache or live character information enters the builder. */
export class HumanBuilder implements Provider<Human, HumanRecipe, BuiltAsset> {
  /** @param packageDigest - Manifest hash verified by the installation.
   * @param studio - Choose the registered rest shape without changing the rig palette.
   * @param legacyRig - Restore the exact pre-motion layout for a retained pin. */
  constructor(
    private readonly packageDigest: string,
    private readonly legacyRig = false,
    private readonly studio = !legacyRig,
  ) {}

  /** @param p - Verified appearance inputs. @returns The same deferred
   * drawing for preparation and build. A gallery research edition may
   * override this only behind a separate manifest digest. */
  protected layout(p: Human) {
    return draft(this.poseParameters(p), this.legacyRig);
  }

  /** @param p - Admitted shape controls. @returns The parameters used by the
   * animation library for this geometry, including any body proportion mapping. */
  protected poseParameters(p: Human): Human {
    return proportions(p, this.studio);
  }

  /** @param input - Prevalidated sparse or complete assignments and lease.
   * @param control - Cancellation and host telemetry.
   * @returns A sealed inventory without a mesh. The two construction passes
   * declare the body and portrait, then the SDK seals the combined result. */
  async prepare(
    input: ProviderInput<Human>,
    control: ProviderControl,
  ): Promise<ProviderResult<HumanRecipe>> {
    control.signal.throwIfAborted();
    if (input.outputType !== undefined && input.outputType !== outputType)
      return { kind: "Unknown", reason: "Unsupported" };
    if (
      input.budget.work < 3 ||
      input.budget.bytes < limits[2].maxBytes ||
      input.budget.triangles < limits[2].maxTriangles
    )
      return { kind: "Unknown", reason: "BudgetExceeded" };
    const p = parameters(input.params);
    const value = await sealAssetRecipe({
      provider: operation,
      outputType,
      recipeVersion: 1,
      packageDigest: this.packageDigest,
      catalog: input.catalog,
      dependencyFingerprint: input.dependencyFingerprint,
      parameters: p,
      construction: construction(this.layout(p), p),
    });
    control.signal.throwIfAborted();
    return { kind: "Witness", value };
  }

  /** @param request - Sealed recipe, one selected level and a bounded lease.
   * @param control - Per-job cancellation. @returns Independent transfer buffers.
   * Verify identity and regenerate the logical landmarks before asking any
   * draw to allocate positions. A rehashed but altered hierarchy is invalid. */
  async build(
    request: BuildRequest<HumanRecipe>,
    control: ProviderControl,
  ): Promise<ProviderResult<BuiltAsset>> {
    const { budget, level } = request;
    control.signal.throwIfAborted();
    if (level !== 0 && level !== 1 && level !== 2)
      return { kind: "Unknown", reason: "Unsupported" };
    if (
      budget.work < 4 ||
      budget.triangles < limits[level].maxTriangles ||
      budget.bytes < limits[level].maxBytes
    )
      return { kind: "Unknown", reason: "BudgetExceeded" };
    const { digest, ...record } = decodeHuman(validatePreparedAsset(request.prepared));
    const d = this.layout(record.parameters);
    if (
      record.packageDigest !== this.packageDigest ||
      (await hashAssetRecipe(record)) !== digest ||
      canonicalJson(record.construction) !== canonicalJson(construction(d, record.parameters))
    )
      throw new ContractFault(
        "InvalidAsset",
        "/characters/recipe",
        "Human construction does not match pinned recipe",
      );
    const geometry = d.render(level, control.signal);
    const rig = motion(this.poseParameters(record.parameters), d.joints, this.legacyRig);
    control.signal.throwIfAborted();
    return { kind: "Witness", value: { schemaVersion: 1, recipe: digest, level, geometry, rig } };
  }
}
