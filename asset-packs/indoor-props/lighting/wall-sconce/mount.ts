import {
  sealAssetRecipe,
  verticalBearing,
  verticalBearingRecipeField,
  type AssetConstruction,
  type AttachmentPort,
  type ColliderRecipe,
  type GalleryValues,
  type GeometryBatch,
  type VerticalMountCandidate,
} from "@scenurgy/asset-sdk";
import {
  canonicalJson,
  parseLocalId,
  parseSymbol,
  type PackPin,
  type Vec3,
} from "@scenurgy/contracts";
import type { SiteProviderPack } from "@scenurgy/settlement-pack/specialists";
import sconce from "./index";

const namespace = "wall-fixtures";
const provider = parseSymbol(namespace + ":sconce", "");
const output = parseSymbol(namespace + ":WallSconce", "");
const part = parseLocalId("plate.back", "");
const datum = parseLocalId("rear.seat", "");
const rotation = [0, 0, 0, 1] as const;

/** Native candidate stock only. There is no automatic generator, editor menu,
 * fitting authority, circuit/scene light or legacy Gallery substitution. */
export const nativeSconceMountStock: SiteProviderPack = {
  namespace,
  version: "1.0.0",
  symbols: [
    { id: output, kind: "type", label: "Native wall-mounted sconce" },
    { id: provider, kind: "provider", label: "Prepare a real sconce rear seat", outputs: [output] },
  ],
  recipes: [],
  externalStock: [{ provider, output, version: "sconce-rear-seat/v1" }],
};

/** @param batches - Original model geometry. @returns Actual extremes of
 * the named rear cap, not the placeholder bounds of the whole fixture. */
function backplate(batches: readonly GeometryBatch[]) {
  const vertices: Vec3[] = [];
  for (const { positions, indices, surfaces } of batches)
    for (const { slot, firstIndex, indexCount } of surfaces) {
      if (slot !== part) continue;
      for (let i = firstIndex; i < firstIndex + indexCount; i++) {
        const j = 3 * Number(indices[i]);
        vertices.push([Number(positions[j]), Number(positions[j + 1]), Number(positions[j + 2])]);
      }
    }
  const z = Math.min(...vertices.map((p) => p[2]));
  const cap = vertices.filter((p) => p[2] === z);
  if (cap.length < 3) throw Error("Native sconce rear plate missing");
  return {
    z,
    front: Math.max(...vertices.map((p) => p[2])),
    min: [Math.min(...cap.map((p) => p[0])), Math.min(...cap.map((p) => p[1]))] as const,
    max: [Math.max(...cap.map((p) => p[0])), Math.max(...cap.map((p) => p[1]))] as const,
  };
}

/** @param pin - Exact installed opt-in namespace. @param catalog - Receiving catalog digest.
 * @param edits - Independent native controls, never a preset name or scale-to-fit hint.
 * @returns Two real native outputs with an explicitly normalised rear datum.
 * Its negative native Z offset is retained in the datum rather than moving
 * or renaming the original Gallery geometry. The dedicated same-leaf backing
 * is inside the plate's machined cap; the loose whole-body collider cannot
 * substitute for this evidence. Its position is not a claim of load strength. */
export async function prepareWallSconceMount(
  pin: PackPin,
  catalog: string,
  edits: GalleryValues,
): Promise<VerticalMountCandidate> {
  if (pin.namespace !== namespace || !pin.version.startsWith("1.0.0-"))
    throw RangeError("Unlinked wall sconce mount");
  const controls = Object.freeze({ ...edits });
  const near = sconce.buildNative(controls, 1);
  const far = sconce.buildNative(controls, 2);
  const plate = backplate(near.geometry);
  if (
    canonicalJson(plate) !== canonicalJson(backplate(far.geometry)) ||
    canonicalJson(near.construction) !== canonicalJson(far.construction)
  )
    throw Error("Sconce rear plate changed between native tiers");
  const leaf = near.construction.parts.find((p) => p.id === part);
  if (!leaf?.parent) throw Error("Missing native backplate frame");
  const root = near.construction.parts.find((p) => p.id === leaf.parent);
  if (
    !root ||
    root.pose.position.some((v) => v !== 0) ||
    root.pose.rotation.some((q, i) => q !== rotation[i])
  )
    throw Error("Backplate seat is not in its original axial group");

  const centre: Vec3 = [
    (plate.min[0] + plate.max[0]) / 2,
    (plate.min[1] + plate.max[1]) / 2,
    plate.z,
  ];
  const delta: Vec3 = [
    centre[0] - leaf.pose.position[0],
    centre[1] - leaf.pose.position[1],
    centre[2] - leaf.pose.position[2],
  ];
  const span: Vec3 = [
    plate.max[0] - plate.min[0],
    plate.max[1] - plate.min[1],
    plate.front - plate.z,
  ];
  // A drafted wall socket uses an interior rectangle, with reserve at the
  // machine bevel and a backing slab no deeper than half the actual plate.
  const hx = span[0] / 2 - 0.002,
    hy = span[1] / 2 - 0.002,
    thickness = span[2] / 2;
  if (!(hx > 0.006 && hy > 0.006 && thickness >= 0.001))
    throw RangeError("Native plate has no usable rear seat");
  const att: AttachmentPort = {
    id: datum,
    part,
    contract: verticalBearing,
    version: 1,
    tolerance: 0.0001,
    required: true,
    pose: { position: delta, rotation },
  };
  const backing: ColliderRecipe = {
    id: parseLocalId("plate.bearing", ""),
    part,
    response: "solid",
    // Keep a slight lateral reserve outside the nominated contact rectangle.
    // This actual proxy still remains inside the smaller native end cap.
    pose: { position: [delta[0], delta[1], delta[2] + thickness / 2], rotation },
    shape: { kind: "box", size: [2 * hx + 0.001, 2 * hy + 0.001, thickness] },
  };
  const construction: AssetConstruction = {
    ...near.construction,
    attachments: [...near.construction.attachments, att],
    colliders: [...near.construction.colliders, backing],
    lods: near.construction.lods.map((lod) => ({ ...lod, ports: [...lod.ports, datum] })),
  };
  const bearing = { min: [-hx, -hy], max: [hx, hy] } as const;
  const recipe = await sealAssetRecipe({
    provider,
    outputType: output,
    packageDigest: pin.digest,
    catalog,
    recipeVersion: 1,
    dependencyFingerprint: pin.digest,
    controls,
    construction,
    [verticalBearingRecipeField]: { port: datum, bearing },
  });
  return {
    recipe,
    port: datum,
    bearing,
    near: { schemaVersion: 1, level: 1, recipe: recipe.digest, geometry: near.geometry },
    far: { schemaVersion: 1, level: 2, recipe: recipe.digest, geometry: far.geometry },
  };
}
