import type { SitePoint } from "./stream";
import { column, type Triangle } from "./cavern-check";
import { openSheet } from "./descent/sheet";

/** @param claims - Labelled triangles read from real end-to-end buffers.
 * @param exits - Distinct centres ordered from high X to low X by the
 * independent passage reader. No seed, section pitch or expected bedding.
 * @returns True only for single-valued wall sheets and a positive rock
 * separation at the feet, torso and head between neighbouring exits.
 * A solid attributed wall folded back on itself is not a valid partition. */
export function separatedRibs(
  claims: ReadonlyMap<string, readonly Triangle[]>,
  exits: readonly { path: string; end: SitePoint }[],
) {
  const casts = new Map<string, Triangle[]>();
  for (const [key, faces] of claims) {
    if (!key.endsWith(":west") && !key.endsWith(":east")) continue;
    const positive = key.endsWith(":west");
    // Project onto YZ, wound so both interior walls must be positive.
    const yz = ([x, y, z]: SitePoint): SitePoint => [positive ? y : -y, z, x];
    const profile = faces.map(([a, b, c]): Triangle => [yz(a), yz(b), yz(c)]);
    if (!openSheet(profile, true)) return false;
    // A quarter-turn makes an X ray an ordinary vertical column test.
    const turn = ([x, y, z]: SitePoint): SitePoint => [-y, x, z];
    casts.set(
      key,
      faces.map(([a, b, c]): Triangle => [turn(a), turn(b), turn(c)]),
    );
  }
  for (const height of [0.22, 1.05, 1.68]) {
    let previous = Infinity;
    for (const {
      path,
      end: [x, y, z],
    } of exits) {
      const prefix = "passage:" + path + ":";
      const west = column(casts.get(prefix + "west") ?? [], -y - height, z, x).floor;
      const east = column(casts.get(prefix + "east") ?? [], -y - height, z, x).ceiling;
      if (!Number.isFinite(east - west) || previous - east < 0.01) return false;
      previous = west;
    }
  }
  return true;
}
