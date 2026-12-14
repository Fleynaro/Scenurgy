import { RawTexture } from "@babylonjs/core/Materials/Textures/rawTexture";
import { Mesh } from "@babylonjs/core/Meshes/mesh";
import { VertexData } from "@babylonjs/core/Meshes/mesh.vertexData";
import type { Scene } from "@babylonjs/core/scene";

/** @param scene - Local scene; the material owns the resulting texture.
 * @returns Four independent repeatable scalar fields for filtered gas
 * contours. No colour, emission or projected lighting is stored here. */
export function plumeNoise(scene: Scene) {
  const bytes = new Uint8Array(64 * 64 * 4);
  let bits = 0x5e11f301;
  for (let i = 0; i < bytes.length; i++) {
    bits ^= bits << 13;
    bits ^= bits >>> 17;
    bits ^= bits << 5;
    bytes[i] = bits >>> 24;
  }
  const tile = RawTexture.CreateRGBATexture(
    bytes,
    64,
    64,
    scene,
    true,
    false,
    RawTexture.TRILINEAR_SAMPLINGMODE,
  );
  tile.name = "Impact turbulence";
  tile.wrapU = tile.wrapV = RawTexture.WRAP_ADDRESSMODE;
  return tile;
}

/** @param scene - Babylon owner for this transient range only.
 * @param group - Same render group as the model; its existing depth hides
 * the far-side effects without another depth target.
 * @param slots - Fixed simultaneous effects.
 * @param layers - Quads per layer, in compositing order.
 * @param name - Diagnostic label.
 * @returns One static quad stream for every simultaneous burst, unpickable
 * and not participating in shadows, bounds of the subject or damage. */
export function plumeStream(
  scene: Scene,
  group: number,
  slots: number,
  layers: readonly number[],
  name: string,
) {
  const mesh = new Mesh(name, scene);
  const vertices = new VertexData();
  const positions: number[] = [],
    uvs: number[] = [],
    indices: number[] = [];
  // Emit all gas first. Sparks and the hot core add emission over the vapour.
  // This stable layering is intentional; there is no per-frame particle sort.
  for (const [layer, count] of layers.entries()) {
    for (let slot = 0; slot < slots; slot++) {
      for (let n = 0; n < count; n++) {
        const first = positions.length / 3;
        positions.push(-1, -1, layer, 1, -1, layer, 1, 1, layer, -1, 1, layer);
        for (let k = 0; k < 4; k++) uvs.push(slot, n);
        indices.push(first, first + 1, first + 2, first, first + 2, first + 3);
      }
    }
  }
  vertices.positions = new Float32Array(positions);
  vertices.uvs = new Float32Array(uvs);
  vertices.indices = new Uint16Array(indices);
  vertices.applyToMesh(mesh);
  mesh.isPickable = false;
  mesh.renderingGroupId = group;
  mesh.alwaysSelectAsActiveMesh = true;
  mesh.setEnabled(false);
  return mesh;
}
