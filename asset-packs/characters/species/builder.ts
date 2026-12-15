import {
  canonicalAssetRecipe,
  hashAssetRecipe,
  linkAssetProvider,
  sealAssetRecipe,
  validatePreparedAsset,
} from "@scenurgy/asset-sdk";
import type {
  AssetConstruction,
  BuildRequest,
  BuiltAsset,
  InstalledProvider,
  PreparedAsset,
  Provider,
  ProviderControl,
  ProviderInput,
  ProviderResult,
} from "@scenurgy/asset-sdk";
import { ContractFault, type PackPin } from "@scenurgy/contracts";
import { proportions } from "../human/base/edition";
import { body } from "../human/body";
import { construction } from "../human/construction";
import { head } from "../human/head";
import { Draft } from "../human/mesh";
import { motion } from "../human/motion";
import { headHeight } from "../human/parameters";
import { bodyPigment, speciesBody } from "./body";
import { crown } from "./crown";
import {
  resolveSpecies,
  speciesDefaults,
  speciesOperation,
  speciesOutput,
  speciesParameters,
  type Species,
} from "./parameters";
import { morphology } from "./traits";
import { speciesStock } from "./vocabulary";

/** Allow for simultaneous horns, crown, fins, claws, coat, applied markings,
 * facial deltas and four animated tail links on top of a clothed human.
 * These are worst-case ceilings, not per-frame allocations. Deviations in
 * metres include the longer limbs of the tallest scaled base. */
const limits = [
  { maxTriangles: 80000, maxBytes: 10 * 1024 * 1024, deviation: 0 },
  { maxTriangles: 40000, maxBytes: 5 * 1024 * 1024, deviation: 0.08 },
  { maxTriangles: 18000, maxBytes: 3 * 1024 * 1024, deviation: 0.17 },
] as const;

/** Store the complete set of raw assignments. A derived, scaled height may
 * exceed the input range, so persisting the sculpt would double-apply it. */
export interface SpeciesRecipe extends PreparedAsset {
  /** All fields, including neutral trims and hidden garment colours. */
  readonly parameters: Species;
}

/** @param record - Checked common SDK envelope.
 * @returns Decoded raw pins for this operation. Sparse requests are valid
 * only before preparation. No missing value can inherit a later default. */
export function decodeSpecies(record: PreparedAsset): SpeciesRecipe {
  if (
    record.provider !== speciesOperation ||
    record.outputType !== speciesOutput ||
    record.recipeVersion !== 1 ||
    !("parameters" in record) ||
    !record.parameters ||
    typeof record.parameters !== "object" ||
    Object.keys(record.parameters).length !== Object.keys(speciesDefaults).length
  )
    throw new ContractFault(
      "InvalidAsset",
      "/characters/species",
      "Incomplete or incompatible species recipe",
    );
  return { ...record, parameters: speciesParameters(record.parameters) };
}

/** @param raw - Complete serialized appearance.
 * @param legacyRig - Retained pre-motion skeleton.
 * @param studio - Use the CC0 chart only with the current provider.
 * @param renderer - Alternate deferred drawing with identical inventory and recipe validation.
 * @returns One anatomical
 * frame and deferred mesh callbacks plus their exact construction inventory.
 * No near-LOD positions need to be allocated for preparation or a far build. */
function assemble(
  raw: Species,
  legacyRig: boolean,
  studio: boolean,
  renderer?: (p: ReturnType<typeof resolveSpecies>) => Draft,
) {
  const p = proportions(resolveSpecies(raw), studio);
  const t = p[morphology];
  const draft = renderer?.(p) ?? new Draft(["hair", "brows"], bodyPigment(p, t), legacyRig);
  if (!renderer) {
    body(draft, p);
    head(draft, p);
    crown(draft, p, t);
    speciesBody(draft, p, t);
  }
  const base = construction(draft, p, speciesStock);
  // The right-handed, +Z forward frame keeps the original foot contacts
  // and locomotion capsule. Reserve 56% stature aft for the longest tail
  // and fin, 41% sideways for the curl and 20% above the scalp for crests.
  const h = p.height;
  const inventory: AssetConstruction = {
    ...base,
    bounds: { min: [-0.41 * h, 0, -0.56 * h], max: [0.41 * h, 1.2 * h, 0.22 * h] },
    lods: base.lods.map((lod) => ({ ...lod, ...limits[lod.level] })),
  };
  return { p, t, draft, inventory };
}

/** Stateless worker provider. All variation is expressed through the same
 * anatomy, garment and motion charts regardless of the parents selected. */
export class SpeciesBuilder implements Provider<Species, SpeciesRecipe, BuiltAsset> {
  /** @param packageDigest - Verified catalog edition.
   * @param studio - Choose the registered rest shape without changing the rig palette.
   * @param legacyRig - Older palette bound to the original species catalog digest.
   * @param drawing - Optional separate Gallery installation. Never chosen by user input. */
  constructor(
    private readonly packageDigest: string,
    private readonly legacyRig = false,
    private readonly studio = !legacyRig,
    private readonly drawing?: (p: ReturnType<typeof resolveSpecies>) => Draft,
  ) {}

  /** @param input - Appearance plus pinned job context.
   * @param control - Host observation and cancellation.
   * @returns A sealed recipe if the coarsest representation fits. */
  async prepare(
    input: ProviderInput<Species>,
    control: ProviderControl,
  ): Promise<ProviderResult<SpeciesRecipe>> {
    control.signal.throwIfAborted();
    if (input.outputType !== undefined && input.outputType !== speciesOutput)
      return { kind: "Unknown", reason: "Unsupported" };
    if (
      input.budget.work < 3 ||
      input.budget.bytes < limits[2].maxBytes ||
      input.budget.triangles < limits[2].maxTriangles
    )
      return { kind: "Unknown", reason: "BudgetExceeded" };
    const parameters = speciesParameters(input.params);
    const { inventory } = assemble(parameters, this.legacyRig, this.studio, this.drawing);
    const value = await sealAssetRecipe({
      provider: speciesOperation,
      outputType: speciesOutput,
      recipeVersion: 1,
      packageDigest: this.packageDigest,
      catalog: input.catalog,
      dependencyFingerprint: input.dependencyFingerprint,
      parameters,
      construction: inventory,
    });
    control.signal.throwIfAborted();
    return { kind: "Witness", value };
  }

  /** @param request - Detached recipe and one selected LOD.
   * @param control - Host observation and cancellation.
   * @returns Fresh skin, expression, motion and material streams. Recompute
   * landmarks before tessellation to reject even a rehashed forged hierarchy. */
  async build(
    request: BuildRequest<SpeciesRecipe>,
    control: ProviderControl,
  ): Promise<ProviderResult<BuiltAsset>> {
    control.signal.throwIfAborted();
    const { budget, level } = request;
    if (level !== 0 && level !== 1 && level !== 2)
      return { kind: "Unknown", reason: "Unsupported" };
    const limit = limits[level];
    if (budget.work < 4 || budget.bytes < limit.maxBytes || budget.triangles < limit.maxTriangles)
      return { kind: "Unknown", reason: "BudgetExceeded" };
    const { digest, ...record } = decodeSpecies(validatePreparedAsset(request.prepared));
    const { draft, inventory, p, t } = assemble(
      record.parameters,
      this.legacyRig,
      this.studio,
      this.drawing,
    );
    if (
      record.packageDigest !== this.packageDigest ||
      (await hashAssetRecipe(record)) !== digest ||
      canonicalAssetRecipe(record.construction) !== canonicalAssetRecipe(inventory)
    )
      throw new ContractFault(
        "InvalidAsset",
        "/characters/species",
        "Recipe does not match anatomy or catalog pin",
      );
    control.signal.throwIfAborted();
    const observation = control.observe?.("characters.species.tessellate");
    try {
      const geometry = draft.render(level, control.signal);
      const rig = motion(p, draft.joints, this.legacyRig);
      // Preserve the eye-line and leave room above for tall horns and antennae.
      // Focus is joint-relative in motion and identical at all detail levels.
      const rise =
        Math.max(
          t.cranium * 0.18,
          t.antennae * 0.48,
          t.horns * 0.38,
          t.crest * 0.36,
          t.spikes * 0.21,
        ) * headHeight(p);
      const focus = {
        ...rig.focus,
        at: [0, rig.focus.at[1] + rise * 0.5, 0] as const,
        radius: rig.focus.radius + rise * 0.48,
      };
      control.signal.throwIfAborted();
      observation?.finish("ok", undefined, {
        level,
        parts: draft.parts.length,
        joints: draft.joints.length,
        draws: geometry.length,
      });
      return {
        kind: "Witness",
        value: { schemaVersion: 1, recipe: digest, level, geometry, rig: { ...rig, focus } },
      };
    } catch (error) {
      observation?.finish(control.signal.aborted ? "cancelled" : "error");
      throw error;
    }
  }
}

/** @param pin - Installed manifest identity.
 * @param studio - Current CC0 cage versus the retained analytic drawing.
 * @param legacyRig - Restore the original pre-motion palette for a retained pin.
 * @returns One typed entry for both the gallery and the normal worker. */
export function linkSpecies(
  pin: PackPin,
  legacyRig = false,
  studio = !legacyRig,
): InstalledProvider {
  return linkAssetProvider({
    pin,
    id: speciesOperation,
    params: speciesParameters,
    prepared: decodeSpecies,
    create: () => new SpeciesBuilder(pin.digest, legacyRig, studio),
  });
}
