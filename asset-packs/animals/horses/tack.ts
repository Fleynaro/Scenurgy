import type { V } from "@scenurgy/asset-sdk/skinned-mesh";
import { type Anatomy, add, mix, mul, rgb, sides } from "../anatomy/shape";
import type { Horse } from "./index";
/** @param d - Sealed inventory draft. @param p - Optional integral tack.
 * @param fore - Shoulder datum. @param hip - Croup datum. @param poll -
 * Head pivot. @param r - Cheek scale. @param w - Rib half-width. @param depth -
 * Barrel half-depth. Equipment follows the same skeleton as the underlying
 * surfaces. No hidden actor or humanoid wardrobe provider is instantiated.
 * @param back - Optional measured saddle station and back stretch for a
 * fitted body. Legacy signed forms retain the interpolated construction. */
export function tack(
  d: Anatomy,
  p: Horse,
  fore: V,
  hip: V,
  poll: V,
  r: number,
  w: number,
  depth: number,
  back?: { centre: V; length: number },
) {
  const h = p.height,
    leather = rgb(p.leather),
    brass = rgb(0xca9842);
  const center = back?.centre ?? add(mix(hip, fore, 0.61), [0, depth * 0.81, 0]);
  const at = (x: number, y: number, z: number) =>
    add(center, [x * w, y * h, z * h * (back?.length ?? 1)]);
  const pt = (x: number, y: number, z: number) => add(poll, mul([x, y, z], r));
  if (p.blanket) {
    d.loft(
      "cloth",
      "coat",
      "barrel",
      "cloth",
      rgb(p.cloth),
      [
        [at(0, -0.043, -0.286), 0, 0, "root"],
        [at(0, -0.047, -0.21), 1.11 * w, h * 0.082, "root"],
        [at(0, -0.05, 0.111), w * 1.16, h * 0.106, "root"],
        [at(0, -0.05, 0.207), 0, 0, "root"],
      ],
      { axis: [0, 0, 1] },
    );
  }
  if (p.saddle) {
    const seat = at(0, 0.064, 0);
    d.loft(
      "saddle",
      "saddle",
      "barrel",
      "leather",
      leather,
      [
        [at(0, 0.04, -0.213), 0, 0, "root"],
        [at(0, 0.052 + p.seat * 0.033, -0.16), w * 0.93, h * 0.06, "root"],
        [at(0, 0.043, -0.043), w * 0.71, h * 0.035, "root"],
        [at(0, 0.065, 0.126), w * 0.78, h * 0.053, "root"],
        [at(0, 0.053, 0.169), 0, 0, "root"],
      ],
      { axis: [0, 0, 1] },
    );
    d.mounts.set("saddle", seat);
    for (const [s, side] of sides) {
      d.oval(
        side + "Flap",
        "saddle",
        "saddle",
        "leather",
        leather,
        at(s * 0.89, -0.057, 0.023),
        [w * 0.3, 0.126 * h, 0.102 * h],
        "root",
      );
      d.oval(
        side + "Strap",
        "harness",
        "saddle",
        "leather",
        leather,
        at(s * 1.123, -0.193, 0.016),
        [h * 0.009, h * 0.156, h * 0.02],
        "root",
      );
      d.oval(
        side + "Stirrup",
        "stirrup",
        "saddle",
        "fitting",
        brass,
        at(s * 1.123, -0.338, 0.016),
        [0.018 * h, 0.021 * h, 0.041 * h],
        "root",
        { last: 1 },
      );
    }
  }
  if (p.bridle) {
    d.loft(
      "noseband",
      "bridle",
      "head",
      "leather",
      leather,
      [
        [pt(0, -1.16, 2.19), 0, 0, "head"],
        [pt(0, -1.26, 2.24), r * 0.635, r * 0.656, "head"],
        [pt(0, -1.37, 2.41), r * 0.639, r * 0.66, "head"],
        [pt(0, -1.42, 2.45), 0, 0, "head"],
      ],
      { axis: [0, 0, 1] },
    );
    for (const [s, side] of sides) {
      const base = pt(s * 0.59, -1.46, 2.41);
      d.loft(side + "Cheekpiece", "bridle", "noseband", "leather", leather, [
        [pt(s * 0.61, 0.58, -0.39), 0, 0, "head"],
        [pt(s * 0.887, -0.22, 0.33), 0.059 * r, 0.081 * r, "head"],
        [pt(s * 0.843, -0.62, 1.13), 0.07 * r, 0.08 * r, "head"],
        [base, r * 0.057, r * 0.068, "head"],
        [pt(s * 0.56, -1.6, 2.5), 0, 0, "head"],
      ]);
      d.oval(
        side + "Ring",
        "buckle",
        "noseband",
        "fitting",
        brass,
        base,
        [0.082 * r, 0.14 * r, 0.13 * r],
        "head",
      );
    }
  }
}
