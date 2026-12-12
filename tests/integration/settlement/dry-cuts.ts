import type { Cell, SiteGeometry } from "@scenurgy/settlement-pack";
import { roadSection } from "@scenurgy/settlement-pack/frontier";

/** A tiny cut in the old street can be invisible from both its hub and the
 * legal new doorway. Shrink only the outside corner, not its centreline.
 * @param mesh - Undamaged survey or signed geometry.
 * @param at - Page-local road station. @param dir - Cardinal step to the target.
 * @param delta - Missing depth at one corner in metres.
 * @param own - Require the face centroid on this station's side of the shared rim.
 * @returns A new surface preserving all unrelated triangles. */
export function cutShoulder(mesh: SiteGeometry, at: Cell, dir: Cell, delta: number, own = false) {
  const copy = structuredClone(mesh);
  const { size: n, cellSize: pitch } = mesh.coverage;
  const { pathHalf } = roadSection(pitch);
  const [dx, dz] = dir;
  for (const b of copy.batches)
    for (const p of b.parts) {
      if (p.part !== "path" || p.owner !== null) continue;
      for (let i = p.firstFace * 3; i < (p.firstFace + p.faceCount) * 3; i++) {
        const k = 3 * Number(b.indices[i]);
        const x = Number(b.positions[k]) - (at[0] + 0.5 - n / 2) * pitch;
        const z = Number(b.positions[k + 2]) - (at[1] + 0.5 - n / 2) * pitch;
        if (
          Math.abs(x * dx + z * dz - pitch / 2) > 1e-5 ||
          Math.abs(z * dx - x * dz - pathHalf) > 1e-5
        )
          continue;
        if (own) {
          let v = 0;
          for (let j = i - (i % 3); j < i - (i % 3) + 3; j++) {
            const m = 3 * Number(b.indices[j]);
            v +=
              (Number(b.positions[m]) - (at[0] + 0.5 - n / 2) * pitch) * dx +
              (Number(b.positions[m + 2]) - (at[1] + 0.5 - n / 2) * pitch) * dz;
          }
          if (v <= 3 * pathHalf || v >= 1.5 * pitch) continue;
        }
        b.positions[k] = Number(b.positions[k]) - dx * delta;
        b.positions[k + 2] = Number(b.positions[k + 2]) - dz * delta;
        return copy;
      }
    }
  throw Error("Missing source shoulder");
}
