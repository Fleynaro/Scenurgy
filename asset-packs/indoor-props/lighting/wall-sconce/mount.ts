import {
  canonicalAssetRecipe,
  sealAssetRecipe,
  verticalBearing,
  verticalBearingRecipeField,
  type AssetConstruction,
  type AttachmentPort,
  type ColliderRecipe,
  type GalleryValues,
  type GeometryBatch,
  type VerticalMountCandidate,
  type VerticalMountMaterializer,
  type VerticalMountReference,
} from "@scenurgy/asset-sdk";
import {
  canonicalJson,
  ContractFault,
  parseLocalId,
  parseSymbol,
  type PackPin,
  type Vec3,
} from "@scenurgy/contracts";
import type { SiteProviderPack } from "@scenurgy/settlement-pack/specialists";
import type { ArticleModel } from "../../technical/plan";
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

/** New optional measured seat, not a rewrite of the retained two-tier recipe. */
export const nativeSconceSeatStock: SiteProviderPack = {
  ...nativeSconceMountStock,
  version: "1.1.0",
  externalStock: [{ provider, output, version: "sconce-reference-seat/v1" }],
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
export function prepareWallSconceMount(
  pin: PackPin,
  catalog: string,
  edits: GalleryValues,
): Promise<VerticalMountCandidate> {
  return prepare(pin, catalog, { ...edits });
}

/** @param pin - Exact reference-seat edition. @param catalog - Its receiving lock.
 * @param edits - Independent native controls. @returns The same native article
 * with a rear seat cut from the actual common machined cap, including LOD0. */
export async function prepareWallSconceSeat(
  pin: PackPin,
  catalog: string,
  edits: GalleryValues,
): Promise<VerticalMountReference> {
  const controls = { ...edits };
  const reference = sconce.buildNative(controls, 0);
  const mounted = await prepare(pin, catalog, controls, reference);
  return {
    ...mounted,
    reference: {
      schemaVersion: 1,
      level: 0,
      recipe: mounted.recipe.digest,
      geometry: reference.geometry,
    },
  };
}

async function prepare(
  pin: PackPin,
  catalog: string,
  edits: GalleryValues,
  reference?: ArticleModel,
): Promise<VerticalMountCandidate> {
  if (pin.namespace !== namespace || !pin.version.startsWith(reference ? "1.1.0-" : "1.0.0-"))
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

  const machined = reference && backplate(reference.geometry);
  if (
    machined &&
    (machined.z !== plate.z ||
      machined.front !== plate.front ||
      canonicalJson(near.construction) !== canonicalJson(reference.construction))
  )
    throw RangeError("Reference plate is not the same native bearing stock");
  // LOD0 breaks the edges on this casting. The flat rear cap is smaller
  // than the lower-tier plate. Seal only the rectangle present in all tiers:
  // the independent verifier still checks its entire indexed coverage.
  const lower = machined
    ? ([Math.max(plate.min[0], machined.min[0]), Math.max(plate.min[1], machined.min[1])] as const)
    : plate.min;
  const upper = machined
    ? ([Math.min(plate.max[0], machined.max[0]), Math.min(plate.max[1], machined.max[1])] as const)
    : plate.max;
  const centre: Vec3 = [(lower[0] + upper[0]) / 2, (lower[1] + upper[1]) / 2, plate.z];
  const delta: Vec3 = [
    centre[0] - leaf.pose.position[0],
    centre[1] - leaf.pose.position[1],
    centre[2] - leaf.pose.position[2],
  ];
  const span: Vec3 = [upper[0] - lower[0], upper[1] - lower[1], plate.front - plate.z];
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
    recipeVersion: reference ? 2 : 1,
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

/** @param pin - Original linked optional sconce stock. @param catalog - Exact retained lock.
 * @returns A pinned read-only native reconstruction, not an installed World operation.
 * Archived controls can request only existing low-level parameters; the original
 * preparation must recreate every canonical field before any output is returned. */
export function wallSconceMountMaterializer(
  pin: PackPin,
  catalog: string,
): VerticalMountMaterializer {
  return {
    pin,
    provider,
    output,
    async reopen(record, signal) {
      signal?.throwIfAborted();
      const version = pin.version.startsWith("1.1.0-") ? 2 : 1;
      if (
        record.catalog !== catalog ||
        record.provider !== provider ||
        record.outputType !== output ||
        record.packageDigest !== pin.digest ||
        record.recipeVersion !== version
      )
        return;
      try {
        const saved = canonicalAssetRecipe(record);
        // canonicalAssetRecipe has already established a bounded data-only value.
        const raw: unknown = Object.entries(record).find(([key]) => key === "controls")?.[1];
        if (!raw || typeof raw !== "object" || Array.isArray(raw)) return;
        const values: Record<string, string | number | boolean> = {};
        for (const [key, value] of Object.entries(raw)) {
          if (
            !sconce.fields.some((field) => field.key === key) ||
            (typeof value !== "number" && typeof value !== "boolean" && typeof value !== "string")
          )
            return;
          values[key] = value;
        }
        if (version === 2) {
          const exact = await prepareWallSconceSeat(pin, catalog, values);
          signal?.throwIfAborted();
          return canonicalAssetRecipe(exact.recipe) === saved ? exact : undefined;
        }
        const mounted = await prepareWallSconceMount(pin, catalog, values);
        signal?.throwIfAborted();
        if (canonicalAssetRecipe(mounted.recipe) !== saved) return;
        const reference = sconce.buildNative(values, 0);
        return {
          ...mounted,
          reference: {
            schemaVersion: 1,
            level: 0,
            recipe: mounted.recipe.digest,
            geometry: reference.geometry,
          },
        };
      } catch (error) {
        signal?.throwIfAborted();
        if (error instanceof RangeError || error instanceof ContractFault) return;
        throw error;
      }
    },
  };
}
