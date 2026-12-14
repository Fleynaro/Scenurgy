import type { GalleryMesh } from "@scenurgy/asset-sdk";

/** Five lower support planes of live, indexed stock, in the model's local frame.
 * The first is exact at rest. The other four catch short rocking excursions
 * without mistaking the corners of an empty box under a rounded body for feet. */
export type Bearing = [number, number, number, number, number];

// Sampling ±4% grade covers the full tilt cone: tan(0.02)*sqrt(2) < 0.04.
export const slope = 0.04;

/** @param mesh - Admitted live stock or an empty retired draw. Removed
 * triangles can leave their vertices in an otherwise unchanged buffer.
 * @returns A worker-side summary. No vertex stream crosses back to ask
 * where the feet are, regardless of how many batches remain. */
function sample(mesh: GalleryMesh): Bearing {
  const { positions: p, indices } = mesh;
  let low = Infinity,
    right = low,
    left = low,
    fore = low,
    aft = low;
  if (!mesh.background)
    for (let i = 0; i < indices.length; i++) {
      const j = 3 * Number(indices[i]);
      const y = Number(p[j + 1]),
        x = slope * Number(p[j]),
        z = slope * Number(p[j + 2]);
      low = Math.min(low, y);
      right = Math.min(right, y + x);
      left = Math.min(left, y - x);
      fore = Math.min(fore, y + z);
      aft = Math.min(aft, y - z);
    }
  return [low, right, left, fore, aft];
}

/** @param stock - Clean draw order at arm. @returns A bounded mirror of
 * current support. Include appended surfaces in the floor check, never in
 * inertia. Discard stale minima when a low point is cut or deformed. */
export function supportSurvey(stock: readonly GalleryMesh[]) {
  const batches = new Map(stock.map((mesh, i) => [i, sample(mesh)]));
  return (changed: readonly { index: number; mesh: GalleryMesh }[]) => {
    for (const { index, mesh } of changed) batches.set(index, sample(mesh));
    const bounds: Bearing = [Infinity, Infinity, Infinity, Infinity, Infinity];
    for (const entry of batches.values()) {
      for (let i = 0; i < bounds.length; i++)
        bounds[i] = Math.min(Number(bounds[i]), Number(entry[i]));
    }
    return bounds;
  };
}

/** @param b - Minima from the worker. @param up - Scene up expressed in
 * local coordinates. @returns Conservatively projected bottom. Every point
 * satisfies each plane, hence any non-negative interpolation of them.
 * Upright (even at arbitrary yaw) this is the exact indexed low point. */
export function projectedBottom(b: Bearing, up: { x: number; y: number; z: number }) {
  const x = Math.abs(up.x) / slope,
    z = Math.abs(up.z) / slope;
  return b[0] * (up.y - x - z) + x * b[up.x >= 0 ? 1 : 2] + z * b[up.z >= 0 ? 3 : 4];
}
