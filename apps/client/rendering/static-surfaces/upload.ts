import { VertexBuffer } from "@babylonjs/core/Buffers/buffer";
import type { Mesh } from "@babylonjs/core/Meshes/mesh";
import { VertexData } from "@babylonjs/core/Meshes/mesh.vertexData";
import type { FaceSheet } from "./lattice";

/** @param mesh - The render target in this frame. @param raw - Validated, bounded numeric surface.
 * The presentation owns its own upload, independent of the host transferring CPU buffers.
 * Never create collision or infer a physical permission from this visual. */
export function uploadSurface(mesh: Mesh, raw: FaceSheet): void {
  const data = new VertexData();
  data.positions = raw.positions.slice();
  data.normals = raw.normals.slice();
  data.indices = raw.indices.slice();
  data.applyToMesh(mesh, false);
  if (
    mesh.getTotalVertices() !== raw.positions.length / 3 ||
    mesh.getTotalIndices() !== raw.indices.length
  )
    throw new Error("Static geometry upload mismatch");
}

/** @param mesh - This renderer's owned, untransformed static mesh.
 * @returns Borrowed Babylon input streams, not a GPU readback or semantic sight proof.
 * The handoff compares the actual retained index and vertex buffers, never just counts. */
export function readSurface(mesh: Mesh): FaceSheet {
  const positions = mesh.getVerticesData(VertexBuffer.PositionKind),
    normals = mesh.getVerticesData(VertexBuffer.NormalKind),
    indices = mesh.getIndices();
  if (
    !mesh.geometry?.getIndexBuffer() ||
    !(positions instanceof Float32Array) ||
    !(normals instanceof Float32Array) ||
    !(indices instanceof Uint16Array)
  )
    throw Error("Unsupported live surface");
  return { positions, normals, indices };
}
