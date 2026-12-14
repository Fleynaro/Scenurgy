import { ContractFault, type QualifiedSymbol } from "@scenurgy/contracts";
import type { AssetConstruction } from "./construction";
import type { AssetRecipeRecord, PreparedAsset } from "./provider";
import type { GalleryValues } from "./gallery";
import type { GalleryFinish } from "./gallery-provider";
import type { BuiltAsset } from "./geometry";
import { canonicalAssetRecipe, hashAssetRecipe, sealAssetRecipe } from "./recipe";
import { validatePreparedAsset, validateBuiltAsset } from "./validation";
import { validateMechanismManifest, type MechanismManifest } from "./mechanisms";

/** Authored recipe and full contact inventory. Re-reading a committed profile
 * must not allocate GPU buffers, call a renderer or rematerialize the object. */
type PreparedFixture = PreparedAsset & {
  readonly outputType: QualifiedSymbol;
  readonly mechanisms: MechanismManifest;
  readonly parameters: GalleryValues;
};
export interface RigidFixturePin {
  readonly catalog: string;
  readonly packageDigest: string;
}
export interface RigidFixtureProvider {
  interactionParameters(input: unknown): GalleryValues;
  interactionProfile(pin: RigidFixturePin, recipe: AssetRecipeRecord): MechanismManifest;
  prepareInteraction(
    pin: RigidFixturePin,
    edits: GalleryValues,
    dependencyFingerprint: string,
    signal: AbortSignal,
  ): Promise<PreparedFixture>;
  buildInteraction(
    pin: RigidFixturePin,
    recipe: AssetRecipeRecord,
    signal: AbortSignal,
  ): Promise<{
    readonly prepared: PreparedFixture;
    readonly built: BuiltAsset;
    readonly palette: Record<string, GalleryFinish>;
  }>;
}

interface FixtureSurvey {
  readonly construction: AssetConstruction;
  readonly mechanisms: MechanismManifest;
  /** Near contact survey only. Called on materialization, never by profile reads. */
  materialize(signal: AbortSignal): {
    readonly geometry: BuiltAsset["geometry"];
    readonly palette: Record<string, GalleryFinish>;
  };
}

/** Keep exact v2 authoring, analytical readback and reification in one place.
 * A provider supplies the complete parameter domain and the same native plan
 * used by its builder. Neither a render-only thumbnail nor a saved control
 * list can introduce a new moving part or replace the authored hinge. */
export function defineRigidFixtureProvider({
  provider,
  outputType,
  parse,
  plan,
  path,
}: {
  readonly provider: QualifiedSymbol;
  readonly outputType: QualifiedSymbol;
  readonly path: string;
  readonly parse: (input: unknown, exact: boolean) => GalleryValues;
  readonly plan: (parameters: GalleryValues) => FixtureSurvey;
}): RigidFixtureProvider {
  function interactionInventory(
    pin: RigidFixturePin,
    parameters: GalleryValues,
    dependencyFingerprint: string,
  ) {
    const work = plan(parameters);
    const { construction, mechanisms } = work;
    validateMechanismManifest(mechanisms, new Set(construction.parts.map((part) => part.id)));
    return {
      work,
      data: {
        ...pin,
        provider,
        outputType,
        recipeVersion: 2,
        dependencyFingerprint,
        construction,
        mechanisms,
        parameters,
      },
    };
  }
  /** Author from sparse dials, but seal the complete assignment, including defaults. */
  async function prepareInteraction(
    pin: RigidFixturePin,
    edits: GalleryValues,
    dependencyFingerprint: string,
    signal: AbortSignal,
  ): Promise<PreparedFixture> {
    signal.throwIfAborted();
    const { data } = interactionInventory(pin, parse(edits, false), dependencyFingerprint);
    const recipe = await sealAssetRecipe(data);
    validatePreparedAsset(recipe);
    signal.throwIfAborted();
    return recipe;
  }
  function verifyInteraction(pin: RigidFixturePin, supplied: AssetRecipeRecord) {
    const { digest, ...recipe } = validatePreparedAsset(supplied);
    if (!("parameters" in recipe))
      throw new ContractFault("InvalidAsset", path, "Missing interactive parameters");
    const parameters = parse(recipe.parameters, true);
    const expected = interactionInventory(pin, parameters, recipe.dependencyFingerprint);
    if (canonicalAssetRecipe(expected.data) !== canonicalAssetRecipe(recipe))
      throw new ContractFault("InvalidAsset", path, "Wrong interactive recipe");
    return { ...expected, digest };
  }
  /** Replay exact admitted parameters, never a viewer slider or preset title. */
  async function buildInteraction(
    pin: RigidFixturePin,
    supplied: AssetRecipeRecord,
    signal: AbortSignal,
  ) {
    signal.throwIfAborted();
    const { work, data, digest } = verifyInteraction(pin, supplied);
    if ((await hashAssetRecipe(data)) !== digest)
      throw new ContractFault("InvalidAsset", path, "Interactive recipe digest mismatch");
    signal.throwIfAborted();
    const { geometry, palette } = work.materialize(signal);
    const built: BuiltAsset = {
      schemaVersion: 1,
      recipe: digest,
      level: 0,
      geometry,
    };
    const prepared = { ...data, digest };
    validateBuiltAsset(prepared, built);
    return { prepared, built, palette };
  }
  // InstalledWorldMechanisms has already checked the recipe envelope digest.
  // Re-derive the analytical joints and inventory without allocating geometry.
  const interactionProfile = (pin: RigidFixturePin, record: AssetRecipeRecord) =>
    verifyInteraction(pin, record).data.mechanisms;

  return {
    interactionParameters: (input: unknown) => parse(input, true),
    prepareInteraction,
    buildInteraction,
    interactionProfile,
  };
}
