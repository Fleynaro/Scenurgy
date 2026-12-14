import { Material } from "@babylonjs/core/Materials/material";
import type { PBRMaterial } from "@babylonjs/core/Materials/PBR/pbrMaterial";
import type { Mesh } from "@babylonjs/core/Meshes/mesh";
import { VertexData } from "@babylonjs/core/Meshes/mesh.vertexData";
import type { SiteBatch } from "@scenurgy/settlement-pack";

/** @param mesh - Native batch.
 * @param batch - Provider streams. @param mat - Reused finish. */
export function upload(mesh: Mesh, batch: SiteBatch, mat: PBRMaterial): void {
  const data = new VertexData();
  data.positions = batch.positions;
  data.normals = batch.normals;
  data.colors = batch.colors;
  data.indices = batch.indices;
  data.applyToMesh(mesh, false);
  mesh.hasVertexAlpha = false;
  mesh.useVertexColors = true;
  mesh.sideOrientation = Material.CounterClockWiseSideOrientation;
  mesh.material = mat;
  mesh.receiveShadows = true;
  mesh.freezeWorldMatrix();
}
