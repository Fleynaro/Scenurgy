import { Vector3 } from "@babylonjs/core/Maths/math.vector";
import type { SiteGeometry } from "@scenurgy/settlement-pack";
import { projection } from "./slope-evidence";
import { substrate } from "./contour-measure";

type TreeReading = {
  low: number;
  wide: number;
  up: number;
  down: number;
  above: number;
  below: number;
  mismatch: number;
};
/** @param mesh - Actual transferred LOD. @param pitch - Station spacing.
 * @returns Independent canopy observations against ground under each
 * triangle centre, not its root, declared habitat or a resampled slope. */
export function reading(mesh: SiteGeometry, pitch: number) {
  const sample = projection([{ mesh, offset: [0, 0] }], pitch);
  const { feet } = substrate(mesh);
  const measured = new Map<string, TreeReading>();
  let centres = 0,
    under = 0,
    bad = 0,
    wood = 0,
    stem = 0,
    marked = 0;
  for (const batch of mesh.batches)
    for (const part of batch.parts) {
      if (!part.part.startsWith("plant:")) continue;
      const key = part.part.split(":").slice(0, 4).join(":");
      const root = feet.get(key + ":stem");
      if (!root) continue;
      let r = measured.get(key);
      if (!r) {
        r = { low: Infinity, wide: 0, up: 0, down: 0, above: 0, below: 0, mismatch: 0 };
        measured.set(key, r);
      }
      const index = (i: number) => Number(batch.indices[i]);
      const pos = (i: number) => Vector3.FromArray(batch.positions, 3 * index(i));
      for (let i = part.firstFace * 3; i < (part.firstFace + part.faceCount) * 3; i += 3) {
        const a = pos(i),
          b = pos(i + 1),
          c = pos(i + 2);
        const face = Vector3.Cross(b.subtract(a), c.subtract(a));
        if (!(face.lengthSquared() > 0)) throw Error("Degenerate canopy");
        let sign = 0;
        for (let j = 0; j < 3; j++) {
          const normal = Vector3.FromArray(batch.normals, 3 * index(i + j));
          if (!(Math.abs(normal.lengthSquared() - 1) < 1e-5))
            throw Error("Invalid transformed normal");
          sign += Vector3.Dot(normal, face);
        }
        if (sign < 0) {
          bad++;
          r.mismatch++;
          if (batch.material === "wood") wood++;
          if (part.part.endsWith(":stem")) stem++;
        }
        marked++;
        if (batch.material !== "leaf") continue;
        const mid = a
          .add(b)
          .add(c)
          .scale(1 / 3);
        const ground = sample(mid.x, mid.z);
        if (!ground) throw Error("Missing terrain");
        if (mid.y < ground.y - 0.001) under++;
        centres++;
        const z = Math.hypot(mid.x - root.x, mid.z - root.z);
        const h = mid.y - root.y;
        r.low = Math.min(r.low, h);
        r.wide = Math.max(r.wide, z);
        const pressure = ground.y - root.y;
        if (pressure > 0.05) {
          r.up += h;
          r.above++;
        }
        if (pressure < -0.05) {
          r.down += h;
          r.below++;
        }
      }
    }
  return { measured, centres, under, bad, marked, wood, stem };
}
