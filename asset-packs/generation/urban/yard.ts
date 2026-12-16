import { clearWalk } from "./pockets";

type Finish = "path" | "drive" | "lawn" | "walk" | "kerb" | "swale";
interface Strip {
  x: number;
  z: number;
  width: number;
  depth: number;
  finish: Finish;
}

/** Common vehicle opening at fence, path and kerb. Measured in metres. */
export const halfDrive = 1.63;
/** Clear passage through the low wall; not a parked-car bay. */
export const halfPath = 1.13;

/** @param width - Surveyed paving width (not necessarily the building width).
 * @param depth - Complete pad, including both public strips.
 * @param apron - Distance from private edge to outer sidewalk.
 * @param garden - Distance from front wall to private edge.
 * @param drive - Signed centre of the garage opening, zero for pedestrian access only.
 * @param landing - Optional depth of the level landing in front of a terraced home.
 * @param isolatedWalk - No legal continuation into adjacent private land.
 * @param gardenEnd - Only this side ends at a planted junction setback.
 * @returns Disjoint tiles in pad-local metres. The passing walk stays unbroken;
 * vehicular access recurs at the kerb in the same alignment as its actual wing.
 * The lowered drive or the front-gate path continues across the planted verge. */
export function gardenTiles(
  width: number,
  depth: number,
  apron: number,
  garden: number,
  drive: number,
  landing = 0,
  isolatedWalk = false,
  gardenEnd?: -1 | 1,
) {
  const strips: Strip[] = [];
  const end = depth / 2,
    front = end - apron,
    half = width / 2;
  const tile = (x0: number, x1: number, z0: number, z1: number, finish: Finish) => {
    const cap = front - garden + landing;
    if (landing > 0 && z0 < cap - 1e-5 && z1 > cap + 1e-5) {
      tile(x0, x1, z0, cap, finish);
      tile(x0, x1, cap, z1, finish);
      return;
    }
    if (x1 > x0 + 1e-5 && z1 > z0 + 1e-5)
      strips.push({ x: (x0 + x1) / 2, z: (z0 + z1) / 2, width: x1 - x0, depth: z1 - z0, finish });
  };
  const kerb = end - 0.28;
  tile(-half, half, -end, front - garden, "lawn");
  tile(-halfPath, halfPath, front - garden, front, "path");
  // Keep a continuous gate-to-drive strip under the same surveyed
  // bearing plane. With no garage, the gate's own crossing continues
  // straight to the public sidewalk. Keep entire rows unchanged.
  const start = isolatedWalk || gardenEnd === -1 ? (drive < 0 ? drive - halfDrive : -halfPath) : -half;
  const stop = isolatedWalk || gardenEnd === 1 ? (drive > 0 ? drive + halfDrive : halfPath) : half;
  tile(start, stop, front, front + clearWalk, "walk");
  // A lone plot on a cut-through might have no neighbouring forecourt at
  // either end. Without a driveway the gate still needs a paved route to
  // the actual street sidewalk. Cut the swale; never cover it with a decal.
  const crossing = drive ? 0 : Math.min(0.83, halfPath);
  if (crossing) tile(-crossing, crossing, front + clearWalk, end, "path");
  for (const sign of [-1, 1]) {
    const lane = sign * drive > 0;
    const x = lane ? Math.abs(drive) : half;
    const inner = lane ? x - halfDrive : half;
    const outer = lane ? x + halfDrive : half;
    const band = (a: number, b: number, z0: number, z1: number, finish: Finish) => {
      if (sign === 1) tile(a, b, z0, z1, finish);
      else tile(-b, -a, z0, z1, finish);
    };
    band(halfPath, inner, front - garden, front, "lawn");
    band(inner, outer, front - garden, front, "drive");
    band(outer, half, front - garden, front, "lawn");
    band(crossing, inner, front + clearWalk, kerb, "swale");
    band(inner, outer, front + clearWalk, end, "drive");
    band(outer, half, front + clearWalk, kerb, "swale");
    band(crossing, inner, kerb, end, "kerb");
    band(outer, half, kerb, end, "kerb");
  }
  // Append instead of inserting: existing planting-stream indices
  // remain stable, and neither piece projects beyond its own apron.
  if (isolatedWalk || gardenEnd) {
    tile(-half, start, front, front + clearWalk, "swale");
    tile(stop, half, front, front + clearWalk, "swale");
  }
  return strips;
}
