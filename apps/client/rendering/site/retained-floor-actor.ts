import { PBRMaterial } from "@babylonjs/core/Materials/PBR/pbrMaterial";
import type { AbstractMesh } from "@babylonjs/core/Meshes/abstractMesh";
import { Mesh } from "@babylonjs/core/Meshes/mesh";
import { VertexData } from "@babylonjs/core/Meshes/mesh.vertexData";
import { TransformNode } from "@babylonjs/core/Meshes/transformNode";
import { Quaternion } from "@babylonjs/core/Maths/math.vector";
import type { Scene } from "@babylonjs/core/scene";
import { validatePreparedAsset } from "@scenurgy/asset-sdk";
import type { SiteBounds, SitePartRange, SitePlan, SitePoint } from "@scenurgy/settlement-pack";
import type { QualifiedSymbol } from "@scenurgy/contracts";
import type { PreviewSurface } from "../../assets/preview/asset-preview-protocol";
import {
  joinedFloorDisplayCurrent,
  type JoinedFloorDisplayProof,
} from "../../composition/site/floor-recipient";
import { makePreviewFinish } from "../preview-finishes";
import { projectPreview } from "../preview-projection";
import { installPreviewSurfaces, surfaceAtFace } from "../preview-surfaces";

/** Materialize only the exact independently re-read joined actor. The native
 * Site uses a centred local display frame; the bound placement uses the
 * same uncentred metre frame as its verified donor. No collision or signed
 * regional page is added to this scene.
 * @param scene - Existing right-handed Site scene (owns all render handles).
 * @param plan - Same verified native Site, never a structurally similar plan.
 * @param proof - Reader-owned actor data for the presently displayed World.
 * @returns Real draw/part/bounds handles without a World or physics writer. */
export function mountRetainedFloorActor(
  scene: Scene,
  plan: SitePlan,
  proof: JoinedFloorDisplayProof,
) {
  if (!scene.useRightHandedSystem || proof.site.plan !== plan || !joinedFloorDisplayCurrent(proof))
    throw Error("Foreign joined furnishing display");
  const body = validatePreparedAsset(proof.asset.recipe);
  const { output } = projectPreview(body, proof.geometry, "retained-floor", 1024 * 1024);
  if (!output.triangles || output.meshes.length === 0) throw Error("No joined furnishing surfaces");
  const parent = new TransformNode(proof.asset.owner, scene);
  const offset = (plan.size * plan.cellSize) / 2;
  const centred = ([x, y, z]: SitePoint): SitePoint => [x - offset, y, z - offset];
  parent.position.set(...centred(proof.asset.pose.position));
  parent.rotationQuaternion = new Quaternion(...proof.asset.pose.rotation);
  const ranges = new Map<AbstractMesh, readonly PreviewSurface[]>();
  const finishes = new Map<QualifiedSymbol, ReturnType<typeof makePreviewFinish>>();
  const finish = (id: QualifiedSymbol) => {
    const cached = finishes.get(id);
    if (cached) return cached;
    const material = makePreviewFinish(id, scene, proof.finishes?.factors);
    const opacity = proof.finishes?.opacity(id);
    if (opacity !== undefined && opacity < 1) {
      // This is the provider's authored raster opacity, not an inference from
      // the verified optical transmission or a physics-obstruction decision.
      material.alpha = opacity;
      material.transparencyMode = PBRMaterial.PBRMATERIAL_ALPHABLEND;
    }
    finishes.set(id, material);
    return material;
  };
  const meshes: Mesh[] = [];
  try {
    for (const batch of output.meshes) {
      const mesh = new Mesh(batch.id, scene, parent);
      const data = new VertexData();
      data.positions = batch.positions;
      data.normals = batch.normals;
      data.indices = batch.indices;
      data.applyToMesh(mesh, false);
      installPreviewSurfaces(mesh, batch.surfaces, finish);
      mesh.receiveShadows = true;
      mesh.computeWorldMatrix(true);
      ranges.set(mesh, batch.surfaces);
      meshes.push(mesh);
    }
  } catch (error) {
    parent.dispose(false, true);
    throw error;
  }
  const bounds: SiteBounds = { min: centred(proof.bounds.min), max: centred(proof.bounds.max) };
  return {
    meshes,
    bounds,
    triangles: output.triangles,
    current: () => joinedFloorDisplayCurrent(proof),
    has: (mesh: AbstractMesh) => joinedFloorDisplayCurrent(proof) && ranges.has(mesh),
    part(mesh: AbstractMesh, face: number): SitePartRange | undefined {
      if (!joinedFloorDisplayCurrent(proof)) return;
      const slots = ranges.get(mesh);
      const surface = slots && surfaceAtFace(slots, face);
      if (!surface) return;
      return {
        owner: proof.asset.owner,
        part: surface.part,
        firstFace: surface.firstIndex / 3,
        faceCount: surface.indexCount / 3,
      };
    },
  };
}
