import type { SitePoint } from "./stream";
import { column, type Triangle } from "./cavern-check";
import { openSheet } from "./descent/sheet";

/** @param claims - Labelled triangles read from real end-to-end buffers.
 * @param exits - Distinct centres ordered from high X to low X by the
 * independent passage reader. No seed, section pitch or expected bedding.
 * @param banked - A sediment bank may intercept the lowest ray before
 * its wall. Higher rays must still find independently exposed side rock.
 * @returns True only for single-valued wall sheets and a positive rock
 * separation at the feet, torso and head between neighbouring exits.
 * A solid attributed wall folded back on itself is not a valid partition. */
export function separatedRibs(
  claims: ReadonlyMap<string, readonly Triangle[]>,
  exits: readonly { path: string; end: SitePoint }[],
  banked = false,
) {
  const casts = new Map<string, Triangle[]>();
  // A quarter-turn makes an X ray an ordinary vertical column test.
  const turn = ([x, y, z]: SitePoint): SitePoint => [-y, x, z];
  for (const [key, faces] of claims) {
    if (!key.endsWith(":west") && !key.endsWith(":east")) continue;
    const positive = key.endsWith(":west");
    // Project onto YZ, wound so both interior walls must be positive.
    const yz = ([x, y, z]: SitePoint): SitePoint => [positive ? y : -y, z, x];
    const profile = faces.map(([a, b, c]): Triangle => [yz(a), yz(b), yz(c)]);
    if (!openSheet(profile, true)) return false;
    casts.set(
      key,
      faces.map(([a, b, c]): Triangle => [turn(a), turn(b), turn(c)]),
    );
  }
  // A cross-section at "ankle level" cannot be compared across
  // sloping passages by casting at *different* world heights. Measure
  // one physical plane above the highest floor. At the lowest height
  // also test each actual terminal's up-sloping footwall before its side.
  const top = banked ? Math.max(...exits.map(({ end }) => end[1])) : undefined;
  for (const height of [0.22, 1.05, 1.68]) {
    let previous = Infinity;
    for (const {
      path,
      end: [x, y, z],
    } of exits) {
      const prefix = "passage:" + path + ":";
      const offset = -(top ?? y) - height;
      let west = column(casts.get(prefix + "west") ?? [], offset, z, x).floor;
      let east = column(casts.get(prefix + "east") ?? [], offset, z, x).ceiling;
      if (banked && height === 0.22) {
        const bed = (claims.get(prefix + "floor") ?? []).map(
          ([a, b, c]): Triangle => [turn(a), turn(b), turn(c)],
        );
        const flank = column(bed, offset, z, x);
        west = Math.max(west, flank.floor);
        east = Math.min(east, flank.ceiling);
      }
      if (!Number.isFinite(east - west) || previous - east < 0.01) return false;
      previous = west;
    }
  }
  return true;
}
