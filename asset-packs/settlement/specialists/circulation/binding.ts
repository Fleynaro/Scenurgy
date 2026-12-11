import { hashAssetRecipe, validatePreparedAsset } from "@scenurgy/asset-sdk";
import type { AssetConstruction } from "@scenurgy/asset-sdk";
import { canonicalHash, parseLocalId, parseSymbol } from "@scenurgy/contracts";
import { sealMeshLayer } from "@scenurgy/generation";
import type { AssetBinding } from "@scenurgy/world";
import type { CirculationInstallation } from "./catalog";
import { owner, type Demand, type Edge } from "./demand";
import type { Placed } from "./placement";
import type { StoredPart } from "./record";
import type { ConstructionSurvey } from "./survey";

export const poseRow = (p: Placed) => ({ role: p.offer.role, x: p.at.x, z: p.at.z });
export const identity = (p: Placed["offer"]) => p.owner ?? owner(p.role);

/** Store a real asset-local construction envelope for every reader of the World occupancy index.
 * The provider emits frame-space streams, so translation is removed exactly once when computing
 * these SDK bounds. A parcel is a non-solid measured substrate and has no fabricated draw call.
 * @param edition - Pinned installation. @param p - Independently measured part.
 * @param demand - Role's original hard requirements. @param outgoing - Joins at its publication.
 * @param fingerprint - Original admitted command hash. @param survey - Source terrain.
 * @param version - Older journals used the measured payload alone as the construction envelope. */
export async function bindPart(
  edition: CirculationInstallation,
  p: Placed,
  demand: Demand,
  outgoing: readonly Edge[],
  fingerprint: string,
  survey: ConstructionSurvey,
  version: number,
  revision: number,
): Promise<AssetBinding> {
  const { offer, physical, at } = p,
    sealed = physical.mesh && (await sealMeshLayer(physical.mesh));
  const geometry = await canonicalHash({
    terrain: survey.grid.sourceDigest,
    material: sealed ?? physical.parcel,
  });
  const placement: StoredPart = { demand, at: poseRow(p), size: offer.size, outgoing, geometry };
  const provider = parseSymbol(offer.provider, ""),
    type = parseSymbol(offer.type, "");
  const { footprint: b, bottom, top, floor } = physical,
    mesh = physical.mesh?.geometry,
    root = parseLocalId("body", "");
  const pose = { position: [0, 0, 0], rotation: [0, 0, 0, 1] } as const;
  const descriptor: AssetConstruction = {
    schemaVersion: 1,
    accuracy: "conservative",
    bounds: {
      min: [(b.minXmm - at.x) / 1000, (bottom - floor) / 1000, (b.minZmm - at.z) / 1000],
      max: [(b.maxXmm - at.x) / 1000, (top - floor) / 1000, (b.maxZmm - at.z) / 1000],
    },
    parts: [{ id: root, type, pose }],
    slots: [],
    attachments: [],
    supports: [],
    colliders: sealed
      ? [
          {
            id: parseLocalId("surface", ""),
            part: root,
            response: "solid",
            pose,
            shape: { kind: "mesh", digest: await canonicalHash(sealed.collision) },
          },
        ]
      : [],
    body: { kind: "static" },
    fracture: { kind: "none", reason: parseSymbol("circulation:staticSurvey", "") },
    lods: [
      {
        level: 0,
        deviation: 0,
        maxTriangles: (mesh?.indices.length ?? 0) / 3,
        maxBytes: mesh
          ? mesh.positions.byteLength +
            mesh.normals.byteLength +
            mesh.indices.byteLength +
            (mesh.mapping.kind === "uv0" ? mesh.mapping.uv.byteLength : 0)
          : 0,
        ports: [],
        exactParts: [root],
      },
    ],
  };
  const raw = {
    provider,
    outputType: type,
    catalog: edition.metadata.lock,
    packageDigest: offer.packageDigest,
    recipeVersion: version,
    dependencyFingerprint: fingerprint,
    ...(version === 2 && { originRevision: revision }),
    construction: version === 1 ? placement : { ...descriptor, ...placement },
  };
  const recipe = { ...raw, digest: await hashAssetRecipe(raw) };
  if (version === 2) validatePreparedAsset(recipe);
  return {
    schemaVersion: 1,
    owner: identity(offer),
    frame: physical.frame,
    pose: { position: [at.x / 1000, floor / 1000, at.z / 1000], rotation: [0, 0, 0, 1] },
    recipe,
  };
}
