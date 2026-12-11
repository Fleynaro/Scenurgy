import { Material } from "@babylonjs/core/Materials/material";
import { Mesh } from "@babylonjs/core/Meshes/mesh";
import { VertexData } from "@babylonjs/core/Meshes/mesh.vertexData";
import type { PBRMaterial } from "@babylonjs/core/Materials/PBR/pbrMaterial";
import type { Scene } from "@babylonjs/core/scene";
import { surfaceCellMetres } from "@scenurgy/contracts";
import type { SurfaceCell } from "@scenurgy/contracts";
import type { LakeLayer } from "./terrain-lake-layer";

/** A disabled, tile-local visual lease. Never create a water collider, full-cell
 * quad or geometry for an open continuation / an unknown hydrology result. */
export function installWaterLayer(
  scene: Scene,
  material: PBRMaterial,
  cell: SurfaceCell,
  layer: LakeLayer,
): Mesh | undefined {
  if (layer.kind !== "WaterMesh") return undefined;
  const mesh = new Mesh("upland-water:" + String(cell.x), scene);
  try {
    mesh.setEnabled(false);
    mesh.isPickable = false;
    mesh.position.set(cell.x * surfaceCellMetres, 0, cell.z * surfaceCellMetres);
    const vertex = new VertexData();
    vertex.positions = layer.positions;
    vertex.normals = layer.normals;
    vertex.indices = layer.indices;
    vertex.applyToMesh(mesh, false);
    mesh.sideOrientation = Material.CounterClockWiseSideOrientation;
    mesh.material = material;
    return mesh;
  } catch (error) {
    mesh.dispose();
    throw error;
  }
}
