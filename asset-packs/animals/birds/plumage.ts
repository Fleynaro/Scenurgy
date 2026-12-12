import { type Anatomy, add, mix, mul, rgb, sides, fade } from "../anatomy/shape";
import type { V } from "@scenurgy/asset-sdk/skinned-mesh";
import type { Bird } from "./index";
/** @param d - Avian construction. @param p - Span and markings.
 * @param h - Breast axis above ground, metres. Both wings are built in an
 * extended neutral pose. Sweeps toward negative Z put the primary tips aft
 * of the wrist. Feather bases share their parent joint so they never detach. */
export function wings(d: Anatomy, p: Bird, h: number) {
  const L = p.length,
    b = 0.5 * p.span * L,
    chord = L * (0.122 + 0.216 * p.chord);
  const base = rgb(p.base),
    dark = rgb(p.dark),
    light = rgb(p.light);
  for (const [s, side] of sides) {
    const wing = side + "Wing",
      wrist = side + "Wrist",
      fan = side + "Fan";
    const pt = (x: number, y: number, z: number): V => [s * x * b, h + y * L, z * L];
    const a = pt(0.059, 0.1, 0.12),
      elbow = pt(0.36, 0.14, 0.15 - p.sweep * 0.14),
      hand = pt(0.598, 0.11, 0.116 - 0.31 * p.sweep);
    d.joint(wing, "root", a);
    d.joint(wrist, wing, elbow);
    d.joint(fan, wrist, hand);
    d.loft(
      wing,
      "wing",
      "trunk",
      "plume",
      (t, _, y) =>
        mix(base, light, fade(y * 1.6) * 0.43 + p.bars * 0.42 * fade(Math.sin(t * 26) * 3)),
      [
        [pt(0, 0.09, 0.07), 0, 0, "root"],
        [a, chord * 0.85, L * 0.089, wing],
        [elbow, chord, L * 0.077, wrist],
        [hand, chord * 0.81, L * 0.056, fan],
        [pt(0.82, 0.1, 0.013 - p.sweep * 0.47), 0, 0, fan],
      ],
      { width: [0, 0, 1], axis: [s, 0, 0], sides: [22, 12, 7] },
    );
    for (let i = 0; i < p.primaries; i++) {
      const f = i / (p.primaries - 1),
        start = add(hand, [0, 0, (f - 0.5) * chord * 1.38]);
      const tip = pt(
        0.67 + 0.33 * Math.sin(f * Math.PI * 0.68),
        0.092 - 0.056 * (1 - f),
        -0.45 * p.sweep + (f - 0.58) * (0.53 + p.fan * 0.44),
      );
      const w = (chord * 3.14) / p.primaries;
      d.loft(
        wing + ".primary" + String(i),
        "primary",
        wing,
        "plume",
        (t) => mix(dark, base, fade(0.81 - t)),
        [
          [start, 0, 0, fan],
          [mix(start, tip, 0.31), w, L * 0.037, fan],
          [mix(start, tip, 0.72), w * 0.73, L * 0.021, fan],
          [tip, 0, 0, fan],
        ],
        { width: [0, 0, 1], sides: [8, 6, 4], steps: [3, 2, 1] },
      );
    }
    for (let i = 0; i < 10; i++) {
      const f = i / 9,
        start = mix(a, hand, f),
        carrier = f < 0.47 ? wing : wrist;
      const tip = add(start, [
        s * 0.154 * L,
        -L * 0.038,
        -chord * (1.37 + 0.16 * Math.sin(f * Math.PI)),
      ]);
      d.loft(
        wing + ".secondary" + String(i),
        "secondary",
        wing,
        "plume",
        (t) => mix(base, dark, fade(t * 3 - 1.6)),
        [
          [start, 0, 0, carrier],
          [mix(start, tip, 0.71), b * 0.057, L * 0.032, carrier],
          [tip, 0, 0, carrier],
        ],
        { last: 1, sides: [8, 6, 4] },
      );
    }
  }
  const root: V = [0, h, -0.29 * L];
  d.joint("tail0", "root", root);
  for (let i = 0; i < 9; i++) {
    const f = (i - 4) / 4,
      start = add(root, [f * 0.061 * L, 0, 0]),
      tip = add(root, [
        f * (0.083 + 0.34 * p.tailSpread) * L,
        -L * (0.087 + 0.027 * f * f),
        -L * (0.36 + 0.59 * p.tailLength + 0.34 * p.fork * f * f),
      ]);
    d.loft(
      "tail." + String(i),
      "tail",
      "trunk",
      "plume",
      mul(rgb(p.tailColor), 0.97 - 0.12 * Math.abs(f)),
      [
        [start, 0, 0, "tail0"],
        [mix(start, tip, 0.4), 0.075 * L, 0.034 * L, "tail0"],
        [mix(start, tip, 0.89), 0.061 * L, 0.022 * L, "tail0"],
        [tip, 0, 0, "tail0"],
      ],
      { sides: [8, 6, 4], steps: [3, 2, 1] },
    );
  }
}
