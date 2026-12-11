import type { Vec3 } from "@scenurgy/contracts";
import type { Paint } from "./materials";
import { aft } from "./mesh";
import type { Plating } from "./mesh";

/** @param count - Admitted drive count. @returns Drawing centres and bell radii.
 * Constant total width keeps even the three-engine variant supported by the transom.
 */
export function drives(count: number) {
  const pitch = 308 / count;
  return Array.from({ length: count }, (_, i) => ({
    x: pitch * (i - (count - 1) / 2),
    radius: Math.min(39, pitch * 0.423),
  }));
}

/** Profile points give position along the keel, radius in bell units and the
 * finish of the strip leading to this point. The return path rolls inside the nozzle.
 */
type Rim = readonly [z: number, r: number, paint: Paint];
const profile: readonly Rim[] = [
  [-393, 0.85, "steel"],
  [-419, 1, "steel"],
  [-426, 1, "ash"],
  [-429, 0.86, "trench"],
  [-436, 0.8, "carbon"],
  [-441, 0.93, "ash"],
  [-445, 0.93, "steel"],
  [-448, 0.79, "trench"],
  [-454, 0.79, "carbon"],
  [-480, 0.96, "steel"],
  [-483, 1, "ash"],
  [-491, 1, "steel"],
  [-495, 0.98, "trench"],
  [-500, 0.98, "ash"],
  [-500, 0.835, "steel"],
  [-493, 0.8, "carbon"],
  [-490, 0.77, "ion"],
  [-479, 0.69, "trench"],
  [-476, 0.64, "ion"],
  [-470, 0.49, "core"],
];
// The middle distance keeps the annular glow and stepped silhouette but
// rolls several small sleeves into continuous shoulders.
const middle: readonly Rim[] = [
  [-393, 0.85, "steel"],
  [-419, 1, "steel"],
  [-426, 1, "ash"],
  [-435, 0.8, "trench"],
  [-444, 0.92, "steel"],
  [-454, 0.79, "trench"],
  [-483, 1, "steel"],
  [-495, 1, "trench"],
  [-500, 0.98, "ash"],
  [-500, 0.835, "steel"],
  [-490, 0.77, "ion"],
  [-479, 0.69, "trench"],
  [-470, 0.49, "core"],
];
const distant: readonly Rim[] = [
  [-397, 1, "steel"],
  [-427, 1, "steel"],
  [-449, 0.79, "trench"],
  [-493, 1, "steel"],
  [-500, 0.98, "ash"],
  [-500, 0.79, "trench"],
  [-481, 0.67, "ion"],
];

/** @param m - Drive bank. Concentric sleeves, radial ribs and an inset luminous throat.
 * Each lathe strip uses its meridian derivative for the outside, including at the return lip.
 */
export function engineBank(m: Plating): void {
  const rings = m.level === 2 ? distant : m.level === 1 ? middle : profile;
  const segments = m.level === 0 ? 32 : m.level === 1 ? 16 : 10;
  for (const { x, radius } of drives(m.params.engineCount)) {
    for (let i = 0; i < segments; i++) {
      const angle = ((i + 0.5) * 2 * Math.PI) / segments;
      /** @param n - Angular sample. @param z - Drawing axial coordinate. @param r - Relative radius.
       * @returns Point on a ring around the shaft, closing exactly onto sample zero.
       */
      const pt = (n: number, z: number, r: number): Vec3 => {
        const theta = ((n % segments) * 2 * Math.PI) / segments;
        return [x + radius * r * Math.cos(theta), radius * r * Math.sin(theta), z];
      };
      for (const [index, [z, r, paint]] of rings.entries()) {
        const previous = rings[index - 1];
        if (!previous) continue;
        const [back, k] = previous;
        const direction: Vec3 = [
          (back - z) * Math.cos(angle),
          (back - z) * Math.sin(angle),
          (r - k) * radius,
        ];
        const shade = paint === "steel" && i % 4 === 0 && back !== z ? "trench" : paint;
        m.face(shade, direction, pt(i, back, k), pt(i + 1, back, k), pt(i + 1, z, r), pt(i, z, r));
        if (index === rings.length - 1)
          m.face("core", aft, pt(i, z, r), pt(i + 1, z, r), [x, 0, z + 1]);
      }
      if (m.level === 0 && i % 2 === 0) {
        // Split cooler fins into a crest and both side faces. Their roots follow
        // the flared casing rather than hanging off a fixed-radius cylinder.
        const radial: Vec3 = [Math.cos(angle), Math.sin(angle), 0];
        const tangent: Vec3 = [-Math.sin(angle), Math.cos(angle), 0];
        const left = pt(i + 0.2, -454, 0.87),
          right = pt(i + 0.8, -454, 0.87);
        const end = pt(i + 0.8, -480, 1.02),
          start = pt(i + 0.2, -480, 1.02);
        m.face("ash", radial, left, right, end, start);
        m.face("trench", tangent, right, end, pt(i + 0.8, -480, 0.94), pt(i + 0.8, -454, 0.78));
        m.face(
          "trench",
          [-tangent[0], -tangent[1], 0],
          left,
          start,
          pt(i + 0.2, -480, 0.94),
          pt(i + 0.2, -454, 0.78),
        );
      }
    }
  }
}
