import type {Survey, XZ, XYZ} from "../../../../../construction/observed-model";
import data from "./link.generated.json";

type Bounds = readonly [number, number, number, number];
type Triangle = readonly [XZ, XZ, XZ];
const cells = data.cells as unknown as Readonly<Record<string, readonly Triangle[]>>;
export const vesenniySourceLaneEvidence = data;
export const vesenniySourceLaneBounds = data.bounds as unknown as Readonly<Record<string, Bounds>>;

/** Draw the recorded lane at the two original Vesennij junctions using one owner per face. */
export function drawVesenniySourceLane(d: Survey, cell?: string): number {
  let triangles = 0;
  const v = (p: XZ): XYZ => [p[0], .027, p[1]];
  for (const [ownerId, items] of Object.entries(cells)) {
    if (cell !== undefined && ownerId !== cell) continue;
    for (const [a, b, c] of items) {
      d.tri("kondratovo.vesenniy.source-lane." + ownerId, "archivedVesenniySourceLane",
        "roadWingTarmac", v(a), v(b), v(c), [0, 1, 0]);
      triangles++;
    }
  }
  return triangles;
}
