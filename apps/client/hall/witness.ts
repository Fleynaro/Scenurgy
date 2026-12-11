/** The existing hall content address keeps its own version. Both fixtures now use the same
 * typed little-endian encoder; moving its source must not change historical witnesses. */
export const hallBufferEvidenceVersion = "hall-buffer-evidence/le-v1";
export {
  sealNumericMeshBuffer as sealHallBuffer,
  sealMeshLayer as sealHallLayer,
} from "../spatial/mesh-witness";
export type { ContactRenderLayers as HallMeshLayer } from "../spatial/mesh-witness";
