import type { Face, HorizontalPatch, Point, RouteMesh } from "@scenurgy/generation/routes/mesh";

// Private precision for this bounded transition only. Lines and plane comparisons
// remain exact (not epsilon-rounded). The full 512 m span fits within 2^51 ticks,
// so integer coordinate differences are exact before the shared BigInt clipping.
export const literalScale = 2 ** 42;
const limit = 256 * literalScale;
const maxFaces = 8192;
export type FaceRefusal = "BudgetExceeded" | "Unsupported" | "InvalidMesh";

/** @param v - Metres from the original indexed frame. @returns An exact tick,
 * or no value when the available coordinate span/precision is unsupported. */
export function literalTick(v: number): number | undefined {
  const tick = v * literalScale;
  return Number.isSafeInteger(tick) && Math.abs(tick) <= limit ? tick : undefined;
}

/** @param mesh - One independently supplied actual render or contact stream.
 * @param window - The bounded XZ footprint and its two collars, in private ticks.
 * @param remaining - Shared count of examined faces across both streams and all owners.
 * @returns Exact local faces and charges, or an explicitly unsupported/malformed result.
 * Do not snap old stock. Coordinates on irrelevant faces need not share this local scale. */
export function literalFaces(
  mesh: RouteMesh,
  window: HorizontalPatch,
  remaining: number,
):
  | {
      readonly faces: readonly Face[];
      readonly examined: number;
      readonly minM: Point;
      readonly maxM: Point;
    }
  | FaceRefusal {
  const { positions, indices } = mesh;
  if (
    !(positions instanceof Float32Array) ||
    !(indices instanceof Uint16Array || indices instanceof Uint32Array) ||
    !(positions.buffer instanceof ArrayBuffer) ||
    !(indices.buffer instanceof ArrayBuffer) ||
    !indices.length ||
    indices.length % 3 ||
    !positions.length ||
    positions.length % 3
  )
    return "InvalidMesh";
  const examined = indices.length / 3;
  if (examined > maxFaces || examined > remaining || positions.length / 3 > maxFaces * 3)
    return "BudgetExceeded";
  const faces: Face[] = [];
  const minM: [number, number, number] = [Infinity, Infinity, Infinity];
  const maxM: [number, number, number] = [-Infinity, -Infinity, -Infinity];
  const x0 = window.x0 / literalScale,
    x1 = window.x1 / literalScale;
  const z0 = window.z0 / literalScale,
    z1 = window.z1 / literalScale;
  /** @param offset - Index-buffer position with known in-bounds storage. */
  const corner = (offset: number): Point | undefined => {
    const start = Number(indices[offset]) * 3;
    const x = positions[start],
      y = positions[start + 1],
      z = positions[start + 2];
    return x === undefined ||
      y === undefined ||
      z === undefined ||
      ![x, y, z].every(Number.isFinite)
      ? undefined
      : [x, y, z];
  };
  /** @param p - Indexed point from a face touching the observed window. */
  const inTicks = ([x, y, z]: Point): Point | undefined => {
    const a = literalTick(x),
      b = literalTick(y),
      c = literalTick(z);
    return a === undefined || b === undefined || c === undefined ? undefined : [a, b, c];
  };
  for (let i = 0; i < indices.length; i += 3) {
    const a = corner(i),
      b = corner(i + 1),
      c = corner(i + 2);
    if (!a || !b || !c) return "InvalidMesh";
    for (const k of [0, 1, 2] as const) {
      minM[k] = Math.min(minM[k], a[k], b[k], c[k]);
      maxM[k] = Math.max(maxM[k], a[k], b[k], c[k]);
    }
    if (
      Math.max(a[0], b[0], c[0]) < x0 ||
      Math.min(a[0], b[0], c[0]) > x1 ||
      Math.max(a[2], b[2], c[2]) < z0 ||
      Math.min(a[2], b[2], c[2]) > z1
    )
      continue;
    const p = inTicks(a),
      q = inTicks(b),
      r = inTicks(c);
    if (!p || !q || !r) return "Unsupported";
    const side =
      BigInt(q[2] - p[2]) * BigInt(r[0] - p[0]) - BigInt(q[0] - p[0]) * BigInt(r[2] - p[2]);
    faces.push({
      points: [p, q, r],
      min: [Math.min(p[0], q[0], r[0]), Math.min(p[1], q[1], r[1]), Math.min(p[2], q[2], r[2])],
      max: [Math.max(p[0], q[0], r[0]), Math.max(p[1], q[1], r[1]), Math.max(p[2], q[2], r[2])],
      // Footprint/support reads only upward orientation. Exact clipping ignores normal.
      normal: [0, side > 0n ? 1 : side < 0n ? -1 : 0, 0],
    });
  }
  return { faces, examined, minM, maxM };
}
