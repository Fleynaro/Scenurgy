import type { V } from "@scenurgy/asset-sdk/skinned-mesh";
import { type Anatomy, mul, rgb, sides } from "../anatomy/shape";
import type { Horse } from "../horses";
import type { Fit } from "./controls";

// Half-sections of the pinned rest skin at 11.25° intervals, in metres
// around a point 50 mm above the facial axis. Measured at s=302/334 mm
// from the poll. The jaw tapers more rapidly than the nasal bridge.
// Sampling once on the authoring mesh keeps the band invariant across LODs.
const back = [
  0.1187, 0.1173, 0.1089, 0.1003, 0.0952, 0.0925, 0.0879, 0.0839, 0.0853, 0.0915, 0.096, 0.1031,
  0.1145, 0.1331, 0.1265, 0.1201, 0.1186,
];
const front = [
  0.1174, 0.1147, 0.109, 0.1035, 0.0997, 0.0946, 0.0877, 0.0835, 0.0836, 0.086, 0.0888, 0.0953,
  0.1061, 0.1088, 0.0981, 0.0929, 0.092,
];

/** @param d - Shared semantic inventory.
 * @param p - Original tack dyes and conformation.
 * @param fit - Bind warp used by the packet, in the same neutral frame.
 * Fit the loop behind the mouth hinge so the lips and tongue remain free.
 * The hardware moves with the head and never follows the animated neck. */
export function bridle(d: Anatomy, p: Horse, fit: Fit) {
  const leather = rgb(p.leather),
    brass = rgb(0xca9842);
  const k = (p.height * p.headSize) / 1.5;
  // Right-handed face frame: +s forward/down, +v forward/up.
  const at = (x: number, v: number, s: number): V =>
    fit([x, 1.95 - 0.742 * s + 0.67 * v, 0.77 + 0.67 * s + 0.742 * v]);
  d.part("noseband", "bridle", "head", at(0, 0.05, 0.318), "leather", 2, (m, lod) => {
    m.grid(
      ([32, 16, 8] as const)[lod],
      4,
      (u, v) => {
        const a = 2 * Math.PI * u,
          j = Math.round(Math.min(u, 1 - u) * 32);
        const rear = back[j] ?? 0,
          fore = front[j] ?? 0;
        // Roll each edge back toward the face, rather than adding a solid
        // leather plug. The fitted crest rises 7 mm off the neutral surface.
        const r = rear + (fore - rear) * v + (v === 0 || v === 1 ? -0.002 : 0.007);
        return m.vertex(
          at(Math.sin(a) * r, 0.05 + Math.cos(a) * r, 0.302 + 0.032 * v),
          "head",
          {},
          leather,
        );
      },
      true,
      true,
    );
  });
  for (const [sign, side] of sides) {
    const end = at(sign * 0.095, 0.029, 0.318);
    // Measured cheek projection. Pass below the eye and curve toward
    // the ear base instead of driving a straight strip through the skull.
    const strap = (x: number, v: number, s: number) => at(sign * x, v, s);
    d.loft(
      side + "Cheekpiece",
      "bridle",
      "noseband",
      "leather",
      leather,
      [
        [strap(0.085, 0.025, -0.094), 0, 0, "head"],
        [strap(0.117, 0.014, -0.06), 0.008 * k, 0.013 * k, "head"],
        [strap(0.128, -0.011, 0), 0.008 * k, 0.013 * k, "head"],
        [strap(0.141, -0.023, 0.089), 0.008 * k, 0.013 * k, "head"],
        [strap(0.134, -0.027, 0.171), 0.008 * k, 0.013 * k, "head"],
        [strap(0.117, 0.002, 0.237), 0.008 * k, 0.013 * k, "head"],
        [end, 0.008 * k, 0.013 * k, "head"],
        [strap(0.091, 0.031, 0.325), 0, 0, "head"],
      ],
      { axis: [0, -0.742, 0.67], sides: [10, 6, 4], steps: [3, 2, 1] },
    );
    d.oval(
      side + "Ring",
      "buckle",
      "noseband",
      "fitting",
      brass,
      end,
      mul([0.008, 0.017, 0.017], k),
      "head",
    );
  }
}
