import type { Vec3 } from "@scenurgy/contracts";
import { sample } from "../../shared/paint";
import { bays, collar, longitude, polar } from "./courses";
import type { Paint } from "./materials";
import type { StationMesh } from "./mesh";
import { mix } from "./frame";

/** Half-height and recess of the continuous equatorial groove, in radii. */
export const halfGap = 0.0105,
  floor = 0.978;

/** @param m - Independent equatorial belt. Emit the two return walls and
 * the recessed central gallery even when the adjacent shell is unfinished.
 * @param variation - Addressable surface and framework seed.
 */
export function trench(m: StationMesh, variation: number): void {
  const count = bays(m.level);
  for (let i = -2 * count; i < 2 * count; i++) {
    const start = longitude(i, count),
      end = longitude(i + 1, count);
    const angular = polar(0, (start + end) / 2);
    const tone = sample(variation, 810000 + i);
    for (const side of [-1, 1]) {
      const rim = side * halfGap;
      const normal: Vec3 = [0, -side, 0];
      m.face(
        tone < 0.21 ? "pale" : "armour",
        angular,
        polar(side * collar, start),
        polar(side * collar, end),
        polar(rim, end),
        polar(rim, start),
        true,
      );
      m.face(
        "steel",
        normal,
        polar(rim, start),
        polar(rim, end),
        polar(rim, end, floor),
        polar(rim, start, floor),
      );
    }
    const a = polar(-halfGap, start, floor),
      b = polar(-halfGap, end, floor),
      c = polar(halfGap, end, floor),
      d = polar(halfGap, start, floor);
    m.face("shadow", angular, a, b, c, d);
    if (m.level === 2) continue;
    const at = (u: number, v: number, depth: number): Vec3 => {
      const point = mix(mix(a, b, u), mix(d, c, u), v);
      return [point[0] * depth, point[1], point[2] * depth];
    };
    const strip = (paint: Paint, l: number, r: number, t: number, h: number, k: number) => {
      m.face(paint, angular, at(l, t, k), at(r, t, k), at(r, t + h, k), at(l, t + h, k));
    };
    strip(tone > 0.72 ? "ash" : "steel", 0.09, 0.94, 0.11, 0.27, 1.002);
    const n = m.level === 0 ? 6 : 2;
    for (let j = 0; j < n; j++) {
      const v = sample(variation, 820000 + i * 8 + j);
      if (v < 0.25) continue;
      strip(
        v > 0.945 ? "red" : "light",
        (j + 0.1) / n,
        (j + 0.58) / n,
        0.24 + (j % 2) * 0.34,
        0.14,
        1.004,
      );
    }
  }
}
