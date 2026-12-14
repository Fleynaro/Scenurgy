import type { GalleryModel } from "@scenurgy/asset-sdk";

/** Initial eye direction shared by the catalog and the workbench. Azimuth is measured from +X toward +Z. */
export const reviewAzimuth = 0.73;
/** @param size - Measured X/Y/Z extents. @returns Elevation in radians above the horizontal.
 * Flat sites expose their plan from a higher eye; upright models retain clear side silhouettes.
 */
export function reviewElevation(size: readonly [number, number, number]): number {
  const horizontal = Math.max(size[0], size[2], 0.001);
  return 0.31 + 0.34 * (1 - Math.min(1, size[1] / horizontal));
}

/** Bounds of the actual indexed geometry in its original right-handed metre frame. */
export interface ModelBounds {
  readonly center: [number, number, number];
  readonly size: [number, number, number];
  readonly span: number;
}

/** @param model - Isolated worker output. Unreferenced vertices may belong to a different part.
 * @returns A finite framing box including flat surfaces. Rejects empty or non-finite geometry.
 */
export function measureModel(model: GalleryModel): ModelBounds {
  const low: [number, number, number] = [Infinity, Infinity, Infinity],
    high: [number, number, number] = [-Infinity, -Infinity, -Infinity];
  // A sky alone still needs finite camera defaults. In a mixed scene the
  // background must never make a distant small body too small to inspect.
  const hasSubject = model.meshes.some((mesh) => !mesh.background);
  for (const { positions, indices, background } of model.meshes) {
    if (hasSubject && background) continue;
    for (const index of indices) {
      for (const axis of [0, 1, 2] as const) {
        const value = positions[index * 3 + axis] ?? NaN;
        low[axis] = Math.min(low[axis], value);
        high[axis] = Math.max(high[axis], value);
      }
    }
  }
  if (![...low, ...high].every(Number.isFinite))
    throw new RangeError("Model has no finite indexed bounds");
  const center: [number, number, number] = [0, 0, 0],
    size: [number, number, number] = [0, 0, 0];
  for (const axis of [0, 1, 2] as const) {
    size[axis] = high[axis] - low[axis];
    center[axis] = low[axis] + size[axis] / 2;
  }
  return { center, size, span: Math.max(...size, 0.001) };
}

/** @param items - Existing indexed subject. No allocations or support geometry.
 * @param center - Surveyed AABB centre. @param alpha - Horizontal orbit in radians.
 * @param beta - Polar angle from up. @param fov - Vertical field of view.
 * @param aspect - Actual framebuffer ratio. @param fraction - Usable height.
 * @returns Minimum radius fitting the signed frustum at the indexed vertices.
 * Sparse silhouettes waste substantial space if all eight bounds corners
 * have to fit. Apply once on fit, never in the camera/animation render loop. */
export function orbitRadius(
  items: readonly {
    source: Pick<GalleryModel["meshes"][number], "positions" | "indices" | "background">;
  }[],
  center: readonly [number, number, number],
  alpha: number,
  beta: number,
  fov: number,
  aspect: number,
  fraction: number,
): number {
  const u = Math.cos(alpha),
    v = Math.sin(alpha),
    h = Math.sin(beta),
    k = Math.cos(beta);
  const slope = Math.tan(fov / 2);
  let radius = 0;
  for (const { source } of items) {
    if (source.background) continue;
    for (const index of source.indices) {
      const x = Number(source.positions[3 * index]) - center[0],
        y = Number(source.positions[3 * index + 1]) - center[1],
        z = Number(source.positions[3 * index + 2]) - center[2];
      const radial = x * u + z * v;
      const toward = radial * h + y * k;
      radius = Math.max(
        radius,
        toward +
          Math.max(
            Math.abs(x * v - z * u) / (aspect * 0.86),
            Math.abs(y * h - radial * k) / fraction,
          ) /
            slope,
      );
    }
  }
  return radius;
}
