import type { Vec3 } from "@scenurgy/contracts";
import { bay } from "./loft";
import type { Skin, Paint } from "./skin";
import {
  shutterCount,
  shutterPocketAft,
  shutterTrackRadius,
  type HandShutter,
} from "./shutter-plan";

type Zone = readonly [number, number, number, number];

/** Form both sides of each steel cassette. The tall dividers, dark waist and
 * the paired stamped grip wells continue across the moving row of doors.
 * Profiles are modelled in metres; neither highlights nor the photo are baked. */
export function drawShutter(m: Skin, leaf: HandShutter) {
  const { x, a, b, thickness } = leaf;
  const half = thickness / 2;
  m.box("slate", [x - half, bay.floor, a], [x + half, bay.top, b]);
  for (const dir of [-1, 1]) {
    const point = (z: number, y: number, depth: number): Vec3 => [
      x + dir * (half + depth * 0.56),
      y,
      z,
    ];
    const quad = (paint: Paint, z: Zone, y: Zone, depth: number | Zone) => {
      const d: Zone = typeof depth === "number" ? [depth, depth, depth, depth] : depth;
      m.face(
        paint,
        [dir, 0, 0],
        point(z[0], y[0], d[0]),
        point(z[1], y[1], d[1]),
        point(z[2], y[2], d[2]),
        point(z[3], y[3], d[3]),
      );
    };
    const rect = (paint: Paint, l: number, r: number, bot: number, top: number, depth: number) =>
      quad(paint, [l, l, r, r], [bot, top, top, bot], depth);
    const l = a + 0.38,
      r = b - 0.38,
      mid = (l + r) / 2;
    // The true recess is behind the stepped alloy shoulders. Its broad horizontal
    // stripe has no emissive/black paint tricks and is present even at fleet LOD.
    rect("carbon", l, r, -0.45, 3.53, 0.036);
    if (m.level === 2) continue;
    rect("ash", l, r, -5.58, -0.58, 0.087);
    rect("ash", l, r, 3.66, 11.56, 0.087);
    quad(
      "slate",
      [l, l + 0.68, r - 1.1, r],
      [-1.42, -0.5, -0.5, -1.42],
      [0.09, 0.047, 0.047, 0.09],
    );
    quad("slate", [l + 0.68, l, r, r - 1.1], [3.57, 4.47, 4.47, 3.57], [0.047, 0.09, 0.09, 0.047]);
    const rib = b - 0.36;
    rect("steel", rib, rib + 0.34, -5.91, 11.89, 0.113);
    if (m.level === 1) continue;
    // The top and bottom wells are opposed trapezoids. Their interior faces
    // and bevel lips lie at different depths so they catch the scene light.
    for (const sign of [-1, 1]) {
      const yc = sign === 1 ? 5.67 : -3.22;
      const shape: Zone = [mid - 3.74, mid - 2.85, mid + 2.85, mid + 3.74];
      quad(
        "steel",
        shape,
        [yc + sign * 0.44, yc - sign * 0.62, yc - sign * 0.62, yc + sign * 0.44],
        [0.119, 0.1, 0.1, 0.119],
      );
      quad(
        "trench",
        [mid - 3.39, mid - 2.7, mid + 2.7, mid + 3.39],
        [yc + sign * 0.3, yc - sign * 0.4, yc - sign * 0.4, yc + sign * 0.3],
        0.122,
      );
      rect("slate", l + 0.12, mid - 3.79, yc + sign * 0.36 - 0.065, yc + sign * 0.36 + 0.065, 0.12);
    }
    for (const y of [-4.75, 0.65, 2.4, 8.75])
      rect("ash", rib + 0.075, rib + 0.255, y, y + 0.16, 0.135);
  }
}

/** Fixed ceiling rails are entirely above the admission envelope. A narrow
 * stern cassette extends outside the aft end of the hull cut to receive ten
 * rigid overlapping leaves; it does not fill the centre of the passage. */
export function drawShutterTracks(m: Skin) {
  for (const s of [-1, 1]) {
    const box = (
      paint: Paint,
      x0: number,
      x1: number,
      y0: number,
      y1: number,
      z0: number,
      z1: number,
    ) => {
      const x = [s * x0, s * x1];
      m.box(paint, [Math.min(...x), y0, z0], [Math.max(...x), y1, z1]);
    };
    // The aft cassette alone houses the nested plates. Its casing stays below
    // the hull maximum and beyond the flight aperture. The bow jamb is fixed.
    const back = shutterPocketAft - 0.2;
    box("carbon", 102.86, 102.97, -5.75, 10.65, back, bay.aft);
    if (m.level === 2) continue;
    box("trench", 89.8, 102.97, 10.65, 12.05, back, bay.aft);
    box("trench", 89.8, 102.97, -6.12, -5.75, back, bay.aft);
    if (m.level === 1) box("steel", 97.65, 102.95, 10.85, 11.22, back, bay.fore);
    else
      for (let i = 0; i < shutterCount; i++) {
        const tx = shutterTrackRadius(i);
        box("steel", tx - 0.17, tx + 0.17, 10.85, 11.22, back, bay.fore);
        box("carbon", tx - 0.09, tx + 0.09, 11.22, 11.95, back, bay.fore);
      }
    if (m.level === 0)
      for (let j = 0; j < 9; j++) {
        const z = bay.aft + 3 + (j * (bay.fore - bay.aft - 6)) / 8;
        box("slate", 96.2, 102.7, 11.5, 12.02, z - 0.4, z + 0.4);
      }
  }
}
