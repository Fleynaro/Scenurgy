import type { SiteFrontier } from "../../site/frontier";
import { directions } from "../../site/lattice";
import { issuedStreetSection } from "../../site/regions/materialization";
import { roadClearance, roadSection } from "../../site/road-profile";

// All dimensions are metres. The flush edge stone is a distinct load-bearing
// surface, not a painted line or an invisible 12 cm step at an entrance.
export const kerbWidth = 0.12;
export const pavingTint = { lane: 0x3c4249, kerb: 0xd0cbbc, walk: 0x9e9e98 } as const;

/** One horizontal, axis-aligned panel in the local coordinate frame of a dry
 * station. The exterior boundary of that station is at ±pitch/2. */
export interface FootwayPanel {
  /** Construction key includes the signed station, side and corner. */
  readonly part: string;
  /** Distinguish the edge strip from the footway slab. */
  readonly tint: number;
  /** West, east, north and south limits in local metres. */
  readonly x0: number;
  readonly x1: number;
  readonly z0: number;
  readonly z1: number;
}

/** @param field - Immutable surveyed and graded field.
 * @param x - Signed station column. @param z - Signed station row.
 * @returns Full-width street authority only on a hard, level, dry link.
 * The existing style transition at 0.39 retains dirt tracks on early sites.
 * Width below the two-sided clearance of an actual pedestrian is not pavement.
 * The existing road bed is clipped across the entire tile, including its
 * half-pitch rim, so the new level wings cannot disappear into the ground. */
export function hasFootways(field: SiteFrontier, x: number, z: number): boolean {
  if (field.plan.style.period <= 0.39 || !issuedStreetSection(field, x, z)) return false;
  const pitch = field.plan.cellSize;
  if (pitch / 2 - roadSection(pitch).pathHalf - kerbWidth < 2 * roadClearance) return false;
  const hub = field.sample(x, z);
  return directions.every(([dx, dz]) => {
    const t = field.sample(x + dx, z + dz);
    return !t.road || (t.y === hub.y && !t.bridge && !t.water && t.port === hub.port);
  });
}

/** @param pitch - Current survey step in metres.
 * @param x - Global signed station X. @param z - Global signed station Z.
 * @param roads - Four-bit mask of connected road arms, +Z,+X,-Z,-X.
 * @param arms - Road arms plus actual door or landing easements.
 * @param add - Receive the exact complement of the existing hub and arms.
 *
 * Intersect two three-band decompositions: (-rim,-half), (-half,half),
 * (half,rim). The central square and every occupied middle arm already
 * belong to the measured path. Footways fill only the empty middle strips
 * and four corner rectangles. A frontage arm doubles as its dropped crossing;
 * do not build a second skin at the same height. At a turn the X kerb has
 * priority in the tiny shared corner. Half-open cuts avoid any duplicate area.
 * No station consults the other page's realization or residency order. */
export function footways(
  pitch: number,
  x: number,
  z: number,
  roads: number,
  arms: number,
  add: (panel: FootwayPanel) => void,
) {
  const half = roadSection(pitch).pathHalf,
    rim = pitch / 2;
  const key = [x, z, ""].join(".");
  const emit = (kerb: boolean, side: string, xa: number, xb: number, za: number, zb: number) => {
    add({
      part: (kerb ? "street.kerb." : "street.walk.") + key + side,
      tint: kerb ? pavingTint.kerb : pavingTint.walk,
      x0: Math.min(xa, xb),
      x1: Math.max(xa, xb),
      z0: Math.min(za, zb),
      z1: Math.max(za, zb),
    });
  };
  for (const [turn, [dx, dz]] of directions.entries()) {
    if ((arms & (1 << turn)) !== 0) continue;
    // For a blocked side of a hub, the pavement follows the central
    // carriageway all the way across this middle band.
    const strip = (kerb: boolean, inner: number, outer: number) => {
      const side = "side" + String(turn);
      if (dx) emit(kerb, side, dx * inner, dx * outer, -half, half);
      else emit(kerb, side, -half, half, dz * inner, dz * outer);
    };
    strip(true, half, half + kerbWidth);
    strip(false, half + kerbWidth, rim);
  }
  for (const sx of [-1, 1])
    for (const sz of [-1, 1]) {
      const side = (sx < 0 ? "w" : "e") + (sz < 0 ? "n" : "s");
      const edgeX = (roads & (1 << (sz > 0 ? 0 : 2))) !== 0;
      const edgeZ = (roads & (1 << (sx > 0 ? 1 : 3))) !== 0;
      const u = half + (edgeX ? kerbWidth : 0),
        v = half + (edgeZ ? kerbWidth : 0);
      if (edgeX) emit(true, side + ".x", sx * half, sx * u, sz * half, sz * rim);
      if (edgeZ) emit(true, side + ".z", sx * u, sx * rim, sz * half, sz * v);
      emit(false, side, sx * u, sx * rim, sz * v, sz * rim);
    }
}
