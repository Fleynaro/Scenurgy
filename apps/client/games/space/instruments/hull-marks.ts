import type { Hull } from "../fleet";
import type { HullMark } from "../battle";

/** @param hull - Immutable, indexed art in native builder coordinates.
 * @returns Up to six distinct actual surface points (port/starboard, fore/aft, dorsal/ventral),
 * with the same semantic owner as the hit artwork. Worker-only sampling: never walk triangles per frame.
 * Separately timed board-game hits choose among these paint marks, not a ballistic solution. */
export function hullMarks(hull: Pick<Hull, "center" | "half" | "meshes">): HullMark[] {
  const best: (HullMark | undefined)[] = [],
    score: number[] = [];
  for (const mesh of hull.meshes) {
    if (
      mesh.nonSolid ||
      mesh.background ||
      mesh.unlit ||
      mesh.skin ||
      mesh.opacity === 0 ||
      mesh.indices.length < 3
    )
      continue;
    const stride = 3 * Math.max(1, Math.floor(mesh.indices.length / (3 * 32)));
    const ranges = mesh.surfaces;
    let r = 0;
    for (let i = 0; i < mesh.indices.length; i += stride) {
      const k = Number(mesh.indices[i]) * 3,
        x = Number(mesh.positions[k]) - hull.center[0],
        y = Number(mesh.positions[k + 1]) - hull.center[1],
        z = Number(mesh.positions[k + 2]) - hull.center[2];
      if (ranges) while (r + 1 < ranges.length && (ranges[r + 1]?.firstIndex ?? Infinity) <= i) r++;
      const range = ranges?.[r],
        part = range?.sourcePart ?? range?.part ?? mesh.part;
      if (!part) continue;
      const coords = [x / hull.half[0], y / hull.half[1], z / hull.half[2]];
      for (let j = 0; j < 6; j++) {
        const axis = j >> 1,
          a = Number(coords[axis]) * (j % 2 ? 1 : -1);
        // Prefer a broad face over a corner shared by unrelated regions.
        const s =
          a -
          0.22 * Math.abs(Number(coords[(axis + 1) % 3])) -
          0.22 * Math.abs(Number(coords[(axis + 2) % 3]));
        if (s > (score[j] ?? -Infinity)) {
          score[j] = s;
          best[j] = { part, point: { x, y, z } };
        }
      }
    }
  }
  return best
    .filter((m): m is HullMark => !!m)
    .filter(
      (m, i, marks) =>
        marks.findIndex(
          (o) =>
            o.part === m.part &&
            o.point.x === m.point.x &&
            o.point.y === m.point.y &&
            o.point.z === m.point.z,
        ) === i,
    );
}
