import { VertexBuffer } from "@babylonjs/core/Buffers/buffer";
import type { Mesh } from "@babylonjs/core/Meshes/mesh";
import { soilAttribute } from "./soil-finish";

/** @param mesh - A staged surface, never a cave or water mesh.
 * @param soil - Admitted bank-relative climate. Bind the bytes directly;
 * do not allocate a Float32 copy or overload alpha (it remains opaque). */
export function bindSoil(mesh: Mesh, soil: Uint8Array): void {
  const attr = new VertexBuffer(mesh.getEngine(), soil, soilAttribute, {
    stride: 4,
    size: 4,
    type: VertexBuffer.UNSIGNED_BYTE,
    normalized: true,
    useBytes: true,
  });
  try {
    mesh.setVerticesBuffer(attr);
  } catch (error) {
    attr.dispose();
    throw error;
  }
}
