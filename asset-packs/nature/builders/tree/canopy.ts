import { canonicalHash, freezeData, parseLocalId, parseSymbol } from "@scenurgy/contracts";
import { sealAssetRecipe, validatePreparedAsset } from "@scenurgy/asset-sdk";
import type {
  AssetConstruction,
  AssetPart,
  SurfaceSlot,
  LocalPose,
  PreparedAsset,
} from "@scenurgy/asset-sdk";
import { treeSpecies, shootCount, stockRadius, peripheralCount } from "./canopy-form";
import type { TreeSpecies } from "./canopy-form";
import type { LandscapeClimate } from "../../landscape/climate";

export const canopyVersion = "nature:woody-stock/v1";
const symbol = (s: string) => parseSymbol("nature:" + s, "/tree");
const local = (s: string) => parseLocalId(s, "/tree");
const pose: LocalPose = { position: [0, 0, 0], rotation: [0, 0, 0, 1] };
// Caps refer to the actual single batch including linear RGBA and indices.
// Conservative deviation estimates are in the unscaled prototype frame.
const tiers = [
  { maxTriangles: 2520, maxBytes: 80 * 1024, deviation: 0 },
  { maxTriangles: 380, maxBytes: 16 * 1024, deviation: 1.1 },
  { maxTriangles: 170, maxBytes: 8 * 1024, deviation: 1.9 },
] as const;

/** @param species - One separately instanced growth habit.
 * @returns Stable physical material and semantic bindings. Parts share the
 * stem frame. Each limb has a distinct key, not a guessed radial sector;
 * batched faces retain these IDs across all representations that emit them. */
function descriptor(species: TreeSpecies): AssetConstruction {
  const parts: AssetPart[] = [],
    slots: SurfaceSlot[] = [];
  const coverage = tiers.map(() => [] as AssetPart["id"][]);
  const register = (
    key: string,
    type: string,
    parent: string | undefined,
    substance: string,
    appearance: string,
    coarsest: number,
  ) => {
    const id = local(key);
    parts.push({ id, type: symbol(type), pose, ...(parent && { parent: local(parent) }) });
    slots.push({
      id,
      part: id,
      substance: symbol(substance),
      appearance: symbol(appearance),
      optical: { kind: "opaque" },
    });
    coverage.forEach((exact, tier) => {
      if (tier <= coarsest) exact.push(id);
    });
  };
  register("stem", "Trunk", undefined, "wood", "bark", 2);
  for (let i = 0; i < shootCount(species); i++) {
    const limb = "limb-" + String(i),
      spray = "spray-" + String(i);
    if (species !== "palm")
      register(limb, "Branch", "stem", "wood", "bark", species === "spruce" ? 0 : 2);
    register(
      spray,
      species === "palm" ? "Frond" : "LeafCluster",
      species === "palm" ? "stem" : limb,
      "foliage",
      species === "spruce" ? "needles" : species === "oak" ? "leaves" : "pinnae",
      2,
    );
    for (let j = 0; j < peripheralCount(species); j++)
      register(
        ["tip", i, j].join("-"),
        species === "palm" ? "Pinna" : "LeafBundle",
        spray,
        "foliage",
        species === "spruce" ? "needles" : species === "oak" ? "leaves" : "pinnae",
        0,
      );
    if (species === "oak")
      for (const prefix of ["left-", "right-"])
        register(prefix + String(i), "LeafCluster", limb, "foliage", "leaves", 0);
  }
  const root = local("root");
  return {
    schemaVersion: 1,
    accuracy: "conservative",
    bounds: { min: [-1.84, -0.29, -1.84], max: [1.84, 6.52, 1.84] },
    parts,
    slots,
    attachments: [
      {
        id: root,
        part: local("stem"),
        contract: symbol("plantCentre"),
        version: 1,
        required: true,
        pose,
        tolerance: 0.001,
      },
    ],
    // A cosmetic root centre is not a mechanical support certificate.
    supports: [],
    colliders: [],
    body: { kind: "static" },
    fracture: { kind: "none", reason: symbol("visualOnly") },
    lods: tiers.map((tier, level) => ({
      ...tier,
      level,
      ports: [root],
      exactParts: coverage[level] ?? [],
    })),
  };
}

/** @param species - One pack-owned prototype. @param catalog - Parent installation pin.
 * @returns An SDK-checked cosmetic stock recipe, never a record of accepted
 * terrain sites or a new World entity. Geometry is built separately on demand. */
export async function prepareCanopy(species: TreeSpecies, catalog: string): Promise<PreparedAsset> {
  if (!treeSpecies.includes(species)) throw Error("Unknown canopy family");
  const provider = symbol("woodyStock");
  const recipe = await sealAssetRecipe({
    provider,
    catalog,
    recipeVersion: 1,
    species,
    packageDigest: await canonicalHash([canopyVersion, treeSpecies, stockRadius]),
    dependencyFingerprint: await canonicalHash([canopyVersion, species, catalog]),
    construction: descriptor(species),
  });
  return freezeData(validatePreparedAsset(recipe));
}

/** @param climate - Actual ground sample at the accepted root.
 * @param priority - Stable scatter draw, independent of tile residency.
 * @returns A quantised species and soil response. Heat/moisture shift the
 * mixture continuously instead of imposing a hard boundary at biome labels.
 * A warm saturated margin may host a palm beside an oak. */
export function growthAt(
  climate: Pick<LandscapeClimate, "temperature" | "moisture" | "saturation">,
  priority: number,
) {
  const { temperature, moisture, saturation } = climate;
  if (
    ![temperature, moisture, saturation].every((v) => v >= 0 && v <= 1) ||
    !Number.isInteger(priority) ||
    priority < 0 ||
    priority > 0xffffffff
  )
    throw Error("Invalid plant climate");
  const u = ((Math.imul(priority ^ 0x238b53a1, 0x6c8e9cf5) >>> 0) + 0.5) / 4294967296;
  const cold = 0.599 - temperature + 0.14 * (0.57 - moisture);
  const wet = moisture * 0.83 + saturation * 0.17;
  const species: TreeSpecies =
    u < cold * 3.85
      ? "spruce"
      : u > 1 - Math.min(temperature - 0.58, wet - 0.43) * 3.74
        ? "palm"
        : "oak";
  return { species, vigour: Math.round(255 * (0.18 + 0.68 * moisture + 0.14 * (1 - saturation))) };
}
