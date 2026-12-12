import { sealAssetRecipe, validateBuiltAsset, validatePreparedAsset } from "@scenurgy/asset-sdk";
import type {
  AssetConstruction,
  AssetPart,
  GalleryModel,
  GeometryBatch,
  LocalPose,
  SurfaceSlot,
} from "@scenurgy/asset-sdk";
import { canonicalHash, parseLocalId } from "@scenurgy/contracts";
import type { LocalId } from "@scenurgy/contracts";
import { sealNumericMeshBuffer } from "@scenurgy/generation";
import type { CosmosVec3 } from "../geometry";
import { cosmosIds, cosmosWorld } from "./catalog";

export const still: LocalPose = { position: [0, 0, 0], rotation: [0, 0, 0, 1] };
export const passive = {
  schemaVersion: 1,
  attachments: [],
  supports: [],
  colliders: [],
  body: { kind: "static" },
  fracture: { kind: "none", reason: cosmosIds.passive },
} as const;

export interface CosmosMeasurement {
  readonly id: string;
  readonly primaryRadiusM: number;
  readonly outerRadiusM: number;
  readonly localRecipeDigest: string;
  readonly geometryDigest: string;
  readonly triangles: number;
  readonly bytes: number;
}

/** The existing numeric encoder admits at most 40,000 items per hash. Chunk a
 * large cloud deterministically rather than raising that limit or hashing JSON floats. */
async function pin(stream: Float32Array | Uint16Array | Uint32Array, signal: AbortSignal) {
  const parts = [];
  for (let offset = 0; offset < stream.length; offset += 32768) {
    signal.throwIfAborted();
    parts.push(await sealNumericMeshBuffer(stream.subarray(offset, offset + 32768)));
  }
  return parts;
}

/** A conservative bound in the asset-local SI coordinate system. */
export function radiusBox(radius: number) {
  return { min: [-radius, -radius, -radius], max: [radius, radius, radius] } as const;
}

/** @param angles - Intrinsic body appearance rotation in degrees, composed as Rz Ry Rx.
 * @param position - Already rebased translation in metres; parent spin is not inherited.
 * @returns The same proper orientation as the Gallery, encoded as a unit XYZW quaternion. */
export function bodyPose(position: CosmosVec3, angles: CosmosVec3): LocalPose {
  const half = Math.PI / 360;
  const [x, y, z] = angles;
  const cx = Math.cos(x * half),
    cy = Math.cos(y * half),
    cz = Math.cos(z * half);
  const sx = Math.sin(x * half),
    sy = Math.sin(y * half),
    sz = Math.sin(z * half);
  return {
    position,
    rotation: [
      sx * cy * cz - cx * sy * sz,
      cx * sy * cz + sx * cy * sz,
      cx * cy * sz - sx * sy * cz,
      cx * cy * cz + sx * sy * sz,
    ],
  };
}

/** @param id - Body-local identity. @param radiusM - Declared SI reference radius.
 * @param model - A real installed, body-local build; never a projected scene or a sky.
 * @param dependencyFingerprint - Pin of the resolved provider and its complete controls.
 * @param signal - Cancellation fence.
 * @returns Exact readback of the physical-scale geometry, or rejects the whole candidate.
 * GeometryBatch has no per-batch origin. Baking an astronomical translation into Float32
 * before validation would destroy small triangles. Keep each measurement in its own frame. */
export async function inspectBody(
  id: string,
  radiusM: number,
  model: GalleryModel,
  dependencyFingerprint: string,
  signal: AbortSignal,
): Promise<CosmosMeasurement> {
  const primary = model.facts?.primaryRadius;
  if (model.presentation !== "space" || typeof primary !== "number" || primary !== 1)
    throw new RangeError(id + ": expected normalized installed source");
  const part = parseLocalId(id, "body");
  const parts = new Map<LocalId, AssetPart>([
    [part, { id: part, type: cosmosIds.body, pose: still }],
  ]);
  const slots = new Map<LocalId, SurfaceSlot>();
  const geometry: GeometryBatch[] = [];
  let maxSquared = 0,
    triangles = 0,
    bytes = 0;
  const descriptors = [];
  // Detach all input and attribution before the first async hash. A transport may
  // legitimately recycle its original buffers once a provisional job completes.
  for (const mesh of model.meshes) {
    signal.throwIfAborted();
    if (!mesh.normals || !mesh.surfaces?.length || mesh.flow || mesh.background || mesh.skin)
      throw new RangeError(id + ": incomplete static body streams");
    const positions = mesh.positions.map((v) => v * radiusM);
    const normals = mesh.normals.slice(),
      indices = mesh.indices.slice(),
      colors = mesh.colors?.slice();
    for (const v of indices) {
      const x = positions[v * 3] ?? NaN,
        y = positions[v * 3 + 1] ?? NaN,
        z = positions[v * 3 + 2] ?? NaN;
      maxSquared = Math.max(maxSquared, x * x + y * y + z * z);
    }
    triangles += indices.length / 3;
    bytes +=
      positions.byteLength + normals.byteLength + indices.byteLength + (colors?.byteLength ?? 0);
    const surfaces = mesh.surfaces.map(({ part: name, slot, firstIndex, indexCount }) => {
      const owner = parseLocalId("surface." + name, "surface");
      const key = parseLocalId("s." + slot + "." + name, "slot");
      parts.set(owner, { id: owner, type: cosmosIds.surface, pose: still, parent: part });
      slots.set(key, {
        id: key,
        part: owner,
        substance: cosmosIds.emission,
        appearance: cosmosIds.appearance,
        optical: { kind: "ignored", reason: cosmosIds.passive },
      });
      return { slot: key, firstIndex, indexCount };
    });
    const batch = parseLocalId("batch." + mesh.part, "mesh");
    geometry.push({
      id: batch,
      positions,
      normals,
      indices,
      ...(colors ? { colors } : {}),
      mapping: { kind: "triplanar", metresPerUnit: radiusM },
      surfaces,
    });
    descriptors.push({
      batch,
      material: mesh.material,
      color: [...mesh.color],
      opacity: mesh.opacity ?? 1,
      emission: mesh.emission ?? 0,
      unlit: mesh.unlit ?? false,
      surfaces,
    });
  }
  if (!(maxSquared > 0) || !Number.isFinite(maxSquared) || !triangles)
    throw new RangeError("Empty celestial geometry");
  const outerRadiusM = Math.sqrt(maxSquared);
  const construction: AssetConstruction = {
    ...passive,
    accuracy: "conservative",
    bounds: radiusBox(outerRadiusM),
    parts: [...parts.values()],
    slots: [...slots.values()],
    lods: [
      {
        level: 0,
        deviation: 0,
        maxTriangles: triangles,
        maxBytes: bytes,
        exactParts: [...parts.keys()].filter((k) => k !== part),
        ports: [],
      },
    ],
  };
  const { catalog, packageDigest } = await cosmosWorld();
  const recipe = await sealAssetRecipe({
    provider: cosmosIds.provider,
    outputType: cosmosIds.body,
    recipeVersion: 1,
    dependencyFingerprint,
    catalog,
    packageDigest,
    construction,
  });
  const verified = validatePreparedAsset(recipe);
  const measured = validateBuiltAsset(verified, {
    schemaVersion: 1,
    level: 0,
    recipe: recipe.digest,
    geometry,
  });
  if (!measured.bounds || measured.triangles !== triangles)
    throw new RangeError("Missing celestial geometry");
  const streams = [];
  for (const g of geometry) {
    signal.throwIfAborted();
    const [positions, normals, indices, colors] = await Promise.all([
      pin(g.positions, signal),
      pin(g.normals, signal),
      pin(g.indices, signal),
      g.colors ? pin(g.colors, signal) : null,
    ]);
    streams.push({ id: g.id, positions, normals, indices, colors });
  }
  const geometryDigest = await canonicalHash({ descriptors, streams });
  return {
    id,
    primaryRadiusM: radiusM,
    outerRadiusM,
    triangles,
    bytes,
    geometryDigest,
    localRecipeDigest: recipe.digest,
  };
}
