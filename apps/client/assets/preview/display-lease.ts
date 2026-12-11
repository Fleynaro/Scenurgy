import type { ShadowGenerator } from "@babylonjs/core/Lights/Shadows/shadowGenerator";
import { Material } from "@babylonjs/core/Materials/material";
import { MultiMaterial } from "@babylonjs/core/Materials/multiMaterial";
import type { PBRMaterial } from "@babylonjs/core/Materials/PBR/pbrMaterial";
import { Quaternion } from "@babylonjs/core/Maths/math.vector";
import type { AbstractMesh } from "@babylonjs/core/Meshes/abstractMesh";
import { Mesh } from "@babylonjs/core/Meshes/mesh";
import { TransformNode } from "@babylonjs/core/Meshes/transformNode";
import { VertexData } from "@babylonjs/core/Meshes/mesh.vertexData";
import type { Scene } from "@babylonjs/core/scene";
import type { LocalPose } from "@scenurgy/asset-sdk";
import type { DurableId, LocalId, QualifiedSymbol } from "@scenurgy/contracts";
import { installPreviewSurfaces } from "../../rendering/preview-surfaces";
import type { AssetPreviewReply, PreviewPart, PreviewSurface } from "./asset-preview-protocol";

/** One active mapping from a GPU mesh back to a specific owner's semantic surface. */
export interface PickBinding {
  readonly owner: DurableId | undefined;
  readonly surfaces: readonly PreviewSurface[];
  readonly partIndex: ReadonlyMap<LocalId, PreviewPart>;
}

/**
 * @param scene - Live renderer context, never transferred to a worker.
 * @param shadows - Shared caster list. Removed meshes must not survive in its cache.
 * @param bindings - Current pick identities for this scene only.
 * @param finish - Scene-owned shared PBR resolver. Leases never release shared finishes.
 * @returns Synchronous installer. A failed partial upload rolls back its own objects
 * before returning control to the render loop. The previous lease stays intact.
 */
export function displayInstaller(
  scene: Scene,
  shadows: ShadowGenerator,
  bindings: Map<AbstractMesh, PickBinding>,
  finish: (appearance: QualifiedSymbol) => PBRMaterial,
) {
  /** @param geometry - Independently checked CPU buffers for this level.
   * @param placement - Optional authoritative rigid pose.
   * @param owner - Durable key for placed geometry, absent in Studio.
   * @returns Idempotent release of all native resources owned by this one level. */
  return (geometry: AssetPreviewReply, placement?: LocalPose, owner?: DurableId) => {
    const meshes: Mesh[] = [];
    const root = placement && new TransformNode(owner ?? "asset-placement", scene);
    const release = () => {
      for (const mesh of meshes) {
        bindings.delete(mesh);
        shadows.removeShadowCaster(mesh);
        const multi = mesh.material;
        mesh.dispose(false, false);
        // A multi-material wrapper is per mesh. Its component materials belong
        // to the scene and may still be in use by the incoming representation.
        if (multi instanceof MultiMaterial) multi.dispose(false, false, false);
      }
      meshes.length = 0;
      if (root && !root.isDisposed()) root.dispose();
    };
    try {
      if (placement && root) {
        root.position.set(...placement.position);
        root.rotationQuaternion = new Quaternion(...placement.rotation);
      }
      const partIndex = new Map(geometry.parts.map((part) => [part.id, part]));
      for (const batch of geometry.meshes) {
        const mesh = new Mesh(batch.id, scene);
        meshes.push(mesh);
        if (root !== undefined) mesh.parent = root;
        const vertex = new VertexData();
        vertex.positions = batch.positions;
        vertex.normals = batch.normals;
        vertex.indices = batch.indices;
        vertex.applyToMesh(mesh, false);
        mesh.sideOrientation = Material.CounterClockWiseSideOrientation;
        installPreviewSurfaces(mesh, batch.surfaces, finish);
        bindings.set(mesh, { surfaces: batch.surfaces, partIndex, owner });
        mesh.receiveShadows = true;
        shadows.addShadowCaster(mesh);
      }
      return release;
    } catch (error) {
      release();
      throw error;
    }
  };
}
