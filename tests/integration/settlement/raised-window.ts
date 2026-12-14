import { assert } from "vitest";
import type { Vec3 } from "@scenurgy/contracts";
import type { buildModule } from "@scenurgy/levels-pack";
import type { RouteMesh } from "@scenurgy/generation/routes/mesh";

export type Module = Awaited<ReturnType<typeof buildModule>>;

/** Keep every triangle in its original winding for the independent native oracle. */
function raw(positions: Float32Array): RouteMesh {
  return { positions, indices: Uint32Array.from({ length: positions.length / 3 }, (_, i) => i) };
}
export function bodies(source: Module) {
  const values: number[] = [];
  for (const { indices, positions } of source.mesh)
    for (const index of indices) {
      if (3 * index + 3 > positions.length) throw Error("Absent visual vertex");
      values.push(...positions.subarray(3 * index, 3 * index + 3));
    }
  return { geometry: raw(new Float32Array(values)), collision: raw(source.contact) };
}

/** All endpoint reaches AND every intervening strip are in this closed box.
 * Drop only provably disjoint triangles before the exact lattice reader.
 * No class/normal filters, snapping, clipping, or made-up fill triangles. */
export function passageWindow(input: RouteMesh, lo: Vec3, hi: Vec3): RouteMesh {
  const xyz: number[] = [];
  for (let i = 0; i < input.indices.length; i += 3) {
    const corners = Array.from(input.indices.subarray(i, i + 3), (index) =>
      input.positions.subarray(3 * index, 3 * index + 3),
    );
    assert(
      corners.length === 3 && corners.every((v) => v.length === 3 && v.every(Number.isFinite)),
    );
    const outside = (axis: number, min: number, max: number) => {
      const points = corners.map((q) => q.at(axis) ?? NaN);
      return Math.max(...points) < min || Math.min(...points) > max;
    };
    if (outside(0, lo[0], hi[0]) || outside(1, lo[1], hi[1]) || outside(2, lo[2], hi[2])) continue;
    for (const corner of corners) xyz.push(...corner);
  }
  return raw(new Float32Array(xyz));
}
