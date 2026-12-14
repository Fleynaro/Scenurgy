import { applyPose, type GalleryMesh, type GalleryModel } from "@scenurgy/asset-sdk";
import type { MechanismPose } from "@scenurgy/asset-runtime/mechanisms";
import type { Vec3 } from "@scenurgy/contracts";

/** A nonbatched draw owns its full index stream. Match the production
 * partitioner rather than requiring the pack to invent redundant ranges. */
function ranges(mesh: GalleryMesh) {
  return mesh.surfaces ?? [{ part: mesh.part, firstIndex: 0, indexCount: mesh.indices.length }];
}

/** A compound actuator may stretch one axis before shifting. Its row-major
 * matrix replaces the quaternion in that case, exactly as the renderer does. */
function moved(point: Vec3, pose: MechanismPose | undefined): Vec3 {
  if (!pose) return point;
  if (!pose.linear)
    return applyPose(point, { position: pose.translation, rotation: pose.rotation });
  const [x, y, z] = point,
    [a, b, c, d, e, f, g, h, i] = pose.linear,
    [u, v, w] = pose.translation;
  return [a * x + b * y + c * z + u, d * x + e * y + f * z + v, g * x + h * y + i * z + w];
}

/** @param model - Actual projection as delivered by the Gallery worker.
 * @param part - Exact leaf, not a material name. @param poses - Current deltas.
 * @param axis - Output coordinate. @returns Interval covered by the referenced vertices. */
export function interval(
  model: GalleryModel,
  part: string,
  poses: readonly MechanismPose[],
  axis: 0 | 1 | 2 = 0,
) {
  const transform = poses.find((p) => p.part === part);
  let lo = Infinity,
    hi = -Infinity;
  for (const mesh of model.meshes)
    for (const range of ranges(mesh)) {
      if (range.part !== part) continue;
      for (const i of mesh.indices.subarray(
        range.firstIndex,
        range.firstIndex + range.indexCount,
      )) {
        const pos = mesh.positions;
        const v = moved(
          [pos[3 * i] ?? NaN, pos[3 * i + 1] ?? NaN, pos[3 * i + 2] ?? NaN],
          transform,
        )[axis];
        lo = Math.min(lo, v);
        hi = Math.max(hi, v);
      }
    }
  if (!Number.isFinite(lo + hi)) throw Error("Invalid or missing range: " + part);
  return [lo, hi] as const;
}

/** Ray along negative depth or height. Read exact moved triangles, not an
 * enclosing stock proxy. The interior must really become visible. */
export function first(
  model: GalleryModel,
  poses: readonly MechanismPose[],
  axis: 1 | 2,
  X: number,
  V: number,
) {
  const index = new Map(poses.map((p) => [p.part, p]));
  const cross = axis === 1 ? 2 : 1;
  let depth = -Infinity,
    owner: string | undefined;
  for (const mesh of model.meshes) {
    for (const { part, firstIndex, indexCount } of ranges(mesh)) {
      const transform = index.get(part);
      const pt = (i: number): Vec3 => {
        const at = 3 * (mesh.indices[i] ?? NaN);
        const a: Vec3 = [
          mesh.positions[at] ?? NaN,
          mesh.positions[at + 1] ?? NaN,
          mesh.positions[at + 2] ?? NaN,
        ];
        return moved(a, transform);
      };
      for (let i = firstIndex; i < firstIndex + indexCount; i += 3) {
        const a = pt(i),
          b = pt(i + 1),
          c = pt(i + 2);
        const det = (b[0] - a[0]) * (c[cross] - a[cross]) - (c[0] - a[0]) * (b[cross] - a[cross]);
        if (Math.abs(det) < 1e-12) continue;
        const u = ((X - a[0]) * (c[cross] - a[cross]) - (V - a[cross]) * (c[0] - a[0])) / det;
        const v = ((b[0] - a[0]) * (V - a[cross]) - (b[cross] - a[cross]) * (X - a[0])) / det;
        const d = a[axis] + u * (b[axis] - a[axis]) + v * (c[axis] - a[axis]);
        if (u >= 0 && v >= 0 && u + v <= 1 && d > depth) {
          owner = part;
          depth = d;
        }
      }
    }
  }
  return owner;
}
