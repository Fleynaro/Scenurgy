import { canonicalHash, freezeData, parseLocalId, parseSymbol } from "@scenurgy/contracts";
import type { LocalId } from "@scenurgy/contracts";
import { sealAssetRecipe, validateBuiltAsset, validatePreparedAsset } from "@scenurgy/asset-sdk";
import type {
  AssetConstruction,
  AssetPart,
  LocalPose,
  PreparedAsset,
  SurfaceSlot,
  AssetValidationOptions,
} from "@scenurgy/asset-sdk";
import { scaffold } from "./arbor";
import { treeGeometry, treeLevels, walkTree } from "./build";
import type { GrowthLevel } from "./build";
import { growth, growthVersion } from "./controls";
import type { Growth } from "./controls";

const id = (s: string) => parseLocalId(s, "/trees");
const symbol = (s: string) => parseSymbol("nature:" + s, "/trees");
const pose: LocalPose = { position: [0, 0, 0], rotation: [0, 0, 0, 1] };
// Geometry caps alone: 70 primary limbs, 7 branches per limb, at most
// 9 crossed sprays and 12 terminal twig ribbons per bud. Atlas and instance
// budgets remain separate; the renderer shares pixels across all levels.
const limits = [
  [38000, 6 * 1024 * 1024],
  [14500, 2 * 1024 * 1024],
  [4200, 640 * 1024],
  [460, 64 * 1024],
  [152, 20 * 1024],
] as const;

/** @param p - Admitted recipe. @returns All logical parts and per-level
 * exact bindings. Limb vertices are expressed in the common plant frame,
 * so parent links need no transforming bone or per-occurrence object. */
function construction(p: Growth): AssetConstruction {
  const graph = scaffold(p);
  const slots: SurfaceSlot[] = [],
    parts: AssetPart[] = [];
  const ports = [id("root")];
  const extent = p.radius * 7 + p.trunkRadius * 8 + p.height * 1.5;
  const lods = treeLevels.map((level) => {
    const exactParts: LocalId[] = [];
    walkTree(p, level, graph, (key, role, parent, finish) => {
      const part = id(key);
      exactParts.push(part);
      if (level) return;
      parts.push({ id: part, type: symbol(role), pose, ...(parent ? { parent: id(parent) } : {}) });
      const leaf = key.endsWith("-fan");
      slots.push({
        id: part,
        part,
        substance: symbol(leaf ? "foliage" : "wood"),
        appearance: symbol(finish),
        // A thin spray covers only part of its supporting plane. Never report
        // the plane as a solid opaque leaf. Exact visual picks must additionally
        // test the atlas mask; this coarse optical model is not ray coverage.
        optical: leaf ? { kind: "transmissive", transmittance: 0.5 } : { kind: "opaque" },
      });
    });
    const [maxTriangles, maxBytes] = limits[level];
    return {
      level,
      exactParts,
      ports,
      maxTriangles,
      maxBytes,
      deviation: level === 0 ? 0 : 2 * extent,
    };
  });
  return {
    schemaVersion: 1,
    accuracy: "conservative",
    bounds: { min: [-extent, -extent, -extent], max: [extent, extent, extent] },
    slots,
    parts,
    attachments: [
      {
        id: id("root"),
        part: id("stem"),
        contract: symbol("plantCentre"),
        version: 1,
        required: true,
        pose,
        tolerance: 0.001,
      },
    ],
    // Cosmetic plants neither grant collision nor change ground facts. A
    // future solid plant operation must negotiate contact and clearances.
    supports: [],
    colliders: [],
    body: { kind: "static" },
    fracture: { kind: "none", reason: symbol("visualOnly") },
    lods,
  };
}

/** All pins needed to reproduce the stock, including arbitrary hybrids. */
export interface GrowthStock extends PreparedAsset {
  readonly shape: Growth;
}

/** @param pins - Sparse shape. @param catalog - Parent installation hash.
 * @param options - SDK validation budgets and observation hooks.
 * @returns Frozen logical stock with no meshes, no new World facts. */
export async function prepareTree(
  pins: Partial<Growth>,
  catalog: string,
  options: AssetValidationOptions = {},
): Promise<GrowthStock> {
  const shape = growth(pins);
  const recipe = await sealAssetRecipe({
    provider: symbol("branchingTree"),
    recipeVersion: 1,
    catalog,
    shape,
    dependencyFingerprint: await canonicalHash([growthVersion, catalog, shape]),
    packageDigest: await canonicalHash([growthVersion, limits]),
    construction: construction(shape),
  });
  validatePreparedAsset(recipe, options);
  return freezeData(recipe);
}

/** @param recipe - Locally validated, immutable stock (not untrusted JSON).
 * @param level - Requested detail. @param options - Host limits and tracing.
 * @returns A measured, validated, transferable batch. A failed proof is
 * never an authorization to drop trees or an implicit quality downgrade. */
export function buildTree(
  recipe: GrowthStock,
  level: GrowthLevel,
  options: AssetValidationOptions = {},
) {
  const g = treeGeometry(growth(recipe.shape), level);
  const output = { schemaVersion: 1, recipe: recipe.digest, level, geometry: [g] } as const;
  const report = validateBuiltAsset(recipe, output, options);
  return { g, output, report };
}
