import { Ray } from "@babylonjs/core/Culling/ray";
import { Vector3 } from "@babylonjs/core/Maths/math.vector";
import { frontierSide as side } from "@scenurgy/settlement-pack/frontier";
import type { Cell, SiteGeometry } from "@scenurgy/settlement-pack";

/** @param p - Original dry station in signed coordinates.
 * @param pitch - Real metric survey spacing.
 * @param pages - The very same transferred geometry used to cook contacts.
 * @returns Independently intersected dry earth elevations. A signed
 * station can have incident triangles on four separate pages. Inspect
 * all of them; do not normalise the cooked height to a presumed answer. */
export function bankFaces(p: Cell, pitch: number, pages: ReadonlyMap<string, SiteGeometry>) {
  const heights: { owner: string; y: number }[] = [];
  const read = (v: number) => new Set([Math.floor(v / side), Math.floor((v - 1) / side)]);
  for (const x of read(p[0]))
    for (const z of read(p[1])) {
      const surface = pages.get([x, z].join(":"));
      if (!surface) throw Error("Missing bank page");
      const local = (s: number, c: number) => (s + 0.5 - (c + 0.5) * side) * pitch;
      const axis = new Ray(new Vector3(local(p[0], x), 64, local(p[1], z)), new Vector3(0, -1, 0));
      for (const b of surface.batches) {
        if (b.material !== "earth") continue;
        const v = (i: number) => Vector3.FromArray(b.positions, Number(b.indices[i]) * 3);
        for (let j = 0; j < b.indices.length; j += 3) {
          const hit = axis.intersectsTriangle(v(j), v(j + 1), v(j + 2));
          if (hit) heights.push({ owner: ["frontier", x, z].join(":"), y: 64 - hit.distance });
        }
      }
    }
  return heights;
}
