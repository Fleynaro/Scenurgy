import type { AssetConstruction, EquipmentBody, GalleryValues } from "@scenurgy/asset-sdk";
import { canonicalHash } from "@scenurgy/contracts";
import { speciesIds } from "../species/profiles";
import { buildGalleryProvider } from "@scenurgy/asset-sdk/gallery-provider";
import { charactersManifest, linkHuman, linkSpecies } from "../index";
import { palette } from "../human/materials";
import { parameters } from "../human/parameters";
import { speciesPalette } from "../species/materials";
import { resolveSpecies, speciesParameters } from "../species/parameters";
import { neutralWardrobe, withHeadControl } from "./controls";
import { bindBody } from "./coverage";

export { equipmentOmitFields } from "./controls";

// JavaScript callers can reach the same boundary without the TypeScript union.
const equipmentKinds: readonly string[] = ["human", "species"];

/**
 * @param kind - Current character builder. Historical pins keep their own
 * exact palette and remain on the normal prepare/build path.
 * @param values - Sparse or complete gallery inputs, including optional LOD.
 * @param instanceId - Optional actor key. A standalone preview uses a stable
 * content address independent of tessellation or inactive garment choices.
 * @returns A neutral rigged body for the shared equipment composer. Never
 * strips a shirt off a completed model: the old sleeve replaces anatomy,
 * so dropping that material after a build would leave holes in the body.
 */
export async function buildEquipmentBody(
  kind: "human" | "species",
  values: GalleryValues,
  instanceId?: string,
): Promise<EquipmentBody> {
  const { lod = "near", ...input } = values;
  const level = ["near", "mid", "far"].indexOf(String(lod));
  if (level < 0 || !equipmentKinds.includes(kind))
    throw Error("Unsupported character or detail level");

  let inventory: AssetConstruction | undefined;
  /** @param construction - Verified inventory for this single materialization.
   * Capture it locally, without caching a second full-resolution body. */
  function observe(construction: AssetConstruction) {
    inventory = construction;
  }

  // Keep the raw species assignment until it enters the builder. Applying
  // inherited stature or limb deltas to that input would double-scale them.
  const species =
    kind === "species" ? { ...speciesParameters(input), ...neutralWardrobe } : undefined;
  const sculpt = species ? resolveSpecies(species) : { ...parameters(input), ...neutralWardrobe };
  const model = await buildGalleryProvider(
    charactersManifest,
    species ? linkSpecies : linkHuman,
    species ?? sculpt,
    level,
    1, // Same deterministic gallery seed as the original two cards.
    species ? speciesPalette(species, level) : palette(sculpt, level),
    undefined,
    species ? "assembly" : "standard",
    observe,
  );
  if (!inventory) throw Error("Missing checked character construction");
  const parents = species ? speciesIds.filter((id) => species[id] > 0) : [];
  const first = parents[0];
  const phenotype =
    !species || !first ? "human" : parents.length === 1 && species[first] === 1 ? first : "hybrid";
  return bindBody(withHeadControl(model), inventory, sculpt, level, {
    instanceId: instanceId ?? "gallery:" + (await canonicalHash([kind, species ?? sculpt])),
    species: phenotype,
  });
}
