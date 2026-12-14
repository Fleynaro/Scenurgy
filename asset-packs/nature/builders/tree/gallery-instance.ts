import type { GalleryMesh, GeometryBatch } from "@scenurgy/asset-sdk";
import type { Vec3 } from "@scenurgy/contracts";
import type { CoarseTreePrototype } from "./prototype";

/** Bake one normalized prototype into a gallery draw. Each instance owns its buffers.
 * @param tree - Production trunk and crown facets in normalized space.
 * @param origin - Root position in the preview frame, metres.
 * @param height - Tip height above the root, metres.
 * @param trunkRadius - Horizontal base radius in metres.
 * @param crownRadius - Outer whorl radius in metres.
 * @param yaw - Rotation around Y in radians.
 * @param suffix - Stable site identity when projecting a distribution.
 * @returns Trunk and crown with inverse-transpose scaled normals.
 */
export function treeMeshes(
  tree: CoarseTreePrototype,
  origin: Vec3,
  height: number,
  trunkRadius: number,
  crownRadius: number,
  yaw: number,
  suffix = "",
): GalleryMesh[] {
  const cs = Math.cos(yaw),
    sn = Math.sin(yaw);
  /** @param source - Normalized part. @param radius - Horizontal scaling. @param color - Part swatch.
   * @returns World-oriented local buffers retaining the prototype material slot and winding. */
  function instance(
    source: GeometryBatch,
    radius: number,
    color: GalleryMesh["color"],
  ): GalleryMesh {
    const positions = new Float32Array(source.positions.length),
      normals = new Float32Array(source.normals.length);
    for (let i = 0; i < positions.length; i += 3) {
      const x = Number(source.positions[i]),
        y = Number(source.positions[i + 1]),
        z = Number(source.positions[i + 2]);
      positions.set(
        [
          origin[0] + radius * (cs * x + sn * z),
          origin[1] + height * y,
          origin[2] + radius * (-sn * x + cs * z),
        ],
        i,
      );
      const nx = Number(source.normals[i]) / radius,
        ny = Number(source.normals[i + 1]) / height,
        nz = Number(source.normals[i + 2]) / radius;
      const length = Math.hypot(nx, ny, nz);
      normals.set([(cs * nx + sn * nz) / length, ny / length, (-sn * nx + cs * nz) / length], i);
    }
    const slot = source.surfaces[0];
    if (!slot) throw new Error("Tree prototype has no finish");
    return {
      part: source.id + suffix,
      material: slot.slot,
      color,
      roughness: 0.94,
      positions,
      normals,
      indices: source.indices,
    };
  }
  return [
    instance(tree.trunk, trunkRadius, [0.36, 0.22, 0.14]),
    instance(tree.crown, crownRadius, [0.18, 0.43, 0.31]),
  ];
}
