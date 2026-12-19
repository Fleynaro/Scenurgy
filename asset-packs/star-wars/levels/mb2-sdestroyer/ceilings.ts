import type { Vec3 } from "@scenurgy/contracts";
import type { Profile } from "./modules";
import type { Soffit } from "./systems";

/** Eight measured major ceilings, not the sky shell. Each band is an
 * XZ station profile in source units, with a verified projected area. The
 * fully detailed workroom and the separate G-passage omit their existing
 * ceiling entries here to keep exact single-surface ownership. */
// The west service plane and workroom plane occupy the same 4,864 SU²
// strip in the export. Present that union only once: the workroom owns
// this coplanar interface, without an artificial gap or alpha seam.
const ceilings = [
  ["hangar-west", 1472, 12353792, [[1040, 4648, -4088, -664, -4088, -664]]],
  [
    "hangar-south",
    1472,
    9945088,
    [
      [1856, 1920, 1728, 3008, -576, 3008],
      [1920, 4608, -576, 3008, -576, 3008],
      [4608, 4672, -576, 3008, 1728, 3008],
    ],
  ],
  [
    "aftiron-long",
    704,
    2689408,
    [
      [1784, 2264, -6704, -6072, -6704, -6072],
      [2264, 3736, -6704, -5296, -6704, -5296],
      [3736, 4232, -6704, -6072, -6704, -6072],
    ],
  ],
  ["aftiron-west", 704, 2221888, [[1024, 2216, -6032, -4168, -6032, -4168]]],
  [
    "service-west",
    384,
    2721696,
    [
      [3736, 3744, -5272, -5272, -5677.333333333333, -5272],
      [3744, 3748, -5677.333333333333, -4664, -5880, -4664],
      [3748, 5216, -5880, -4664, -5880, -4664],
      [5216, 5864, -5880, -4444, -5880, -4444],
    ],
  ],
  [
    "service-side-run",
    384,
    2903872,
    [
      [4672, 4824, -3112, -2304, -3680, -1915.555556],
      [4824, 4888, -3680, -1915.555556, -3680, -1752],
      [4888, 5208, -3680, -1752, -3680, -1752],
      [5208, 5688, -3680, -872, -3680, -872],
      [5688, 6080, -3680, -2344, -3680, -3032],
      [5688, 5720, -2344, -872, -2344, -872],
      [5720, 6040, -2344, -1752, -2344, -1752],
    ],
  ],
  [
    "service-forward",
    384,
    1320896,
    [
      [4672, 4688, -256, 172, -848, 172.105263],
      [4688, 5280, -848, 172.105263, -848, 176],
      [5280, 5664, -848, 176, -848, 176],
      [5664, 6024, -848, 176, -848, -144],
    ],
  ],
  ["service-transfer", 384, 309312, [[5248, 5680, -4420, -3704, -4420, -3704]]],
] as const;

/** Original major roof faces become reuseable soffit pieces with their
 * actual profiles, negative-Y front faces, and material-independent
 * opaque contact. Ordered stations keep adjacent pieces abutting. */
export function surveyedCeilings(scale: number, origin: Vec3): readonly Soffit[] {
  const x = (n: number) => (n - origin[0]) * scale,
    y = (n: number) => (n - origin[1]) * scale,
    z = (n: number) => (n - origin[2]) * scale;
  return ceilings.flatMap(([id, height, ref, bands]) => {
    const area = bands.reduce((a, [u, v, l, h, s, t]) => a + ((v - u) * (h - l + t - s)) / 2, 0);
    if (Math.abs(area - ref) > 1e-3)
      throw new RangeError("Ceiling no longer agrees with plane witness: " + id);
    return bands.map(([u, v, l, h, s, t]) => {
      const p: Profile = [x(u), x(v), z(l), z(h), z(s), z(t)];
      // Room addresses anchor per-slab IDs to the survey, not array order.
      return {
        id: "structure.ceiling." + id + ".x" + String(u) + ".z" + String(Math.round(l * 1000)),
        p,
        y: y(height),
        thickness: 0.14,
      };
    });
  });
}
