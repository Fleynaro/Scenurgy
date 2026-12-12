import type { V } from "@scenurgy/asset-sdk/skinned-mesh";
import { add, type Anatomy, fade, mix, mul, rgb, sides, type Stock, type Morph } from "./shape";
/** @param d - Skeleton. @param c - Left eye, mirror in X. @param r - Radius.
 * @param iris - Linear pigment. @param lid - Surround. @param stock - Tissue.
 * @param sideView - Fraction of a quarter turn to the side. The eye retracts
 * into its socket as the aperture flattens, leaving a closed eyelid behind. */
export function eyes(d: Anatomy, c: V, r: number, iris: V, lid: V, stock: Stock, sideView = 0.3) {
  for (const [s, side] of sides) {
    const p: V = [s * c[0], c[1], c[2]],
      id = side + "Eye",
      channel = s === 1 ? "eyeBlinkLeft" : "eyeBlinkRight";
    const look: V = [s * Math.sin((sideView * Math.PI) / 2), 0, Math.cos((sideView * Math.PI) / 2)];
    const blink: Morph = (point) => ({
      [channel]: add(mul(look, -r * 0.75), [0, (p[1] - point[1]) * 0.96, 0]),
    });
    d.oval(
      id + ".lid",
      "eyelid",
      "head",
      stock,
      lid,
      add(p, mul(look, -0.38 * r)),
      [1.27 * r, 1.03 * r, 1.27 * r],
      "head",
    );
    d.oval(id, "eye", id + ".lid", "eye", rgb(0x190f0d), p, [r, 0.79 * r, r], "head", {
      morph: blink,
    });
    d.oval(
      id + ".iris",
      "iris",
      id,
      "eye",
      iris,
      add(p, mul(look, r * 0.62)),
      [0.49 * r, 0.51 * r, 0.49 * r],
      "head",
      { morph: blink, last: 1 },
    );
    d.oval(
      id + ".pupil",
      "pupil",
      id,
      "eye",
      rgb(0x0a090c),
      add(p, mul(look, r * 0.89)),
      [0.31 * r, 0.33 * r, 0.31 * r],
      "head",
      { morph: blink, last: 1 },
    );
    d.oval(
      id + ".glint",
      "pupil",
      id,
      "eye",
      rgb(0xf5ede1),
      add(add(p, mul(look, 1.15 * r)), [-0.13 * r, 0.19 * r, 0]),
      [0.11 * r, 0.11 * r, 0.11 * r],
      "head",
      { morph: blink, last: 0 },
    );
  }
}
/** @param d - Head carrier. @param hinge - Back of the mouth. @param span -
 * Jaw length. @param w - Jaw radius. @param tint - Outer lip. @param tongue -
 * Oral pigment. @param stock - Outer material. @param bite - Canines.
 * @param fork - Split tip. The tongue uses a corrective product of two
 * channels: extending it with a closed jaw must never break the silhouette. */
export function mouth(
  d: Anatomy,
  hinge: V,
  span: number,
  w: number,
  tint: V,
  tongue: V,
  stock: Stock,
  bite = true,
  fork = false,
) {
  const at = (x: number, y: number, z: number) => add(hinge, [x * w, y * w, z * span]);
  // Positive X rotation swings +Z down. Endpoint-exact shape interpolation
  // leaves a stationary hinge while preserving thickness at full opening.
  const jaw: Morph = (p) => {
    const y = p[1] - hinge[1],
      z = p[2] - hinge[2],
      a = 0.55;
    return {
      jawOpen: [
        0,
        (Math.cos(a) - 1) * y - Math.sin(a) * z,
        Math.sin(a) * y + (Math.cos(a) - 1) * z,
      ],
    };
  };
  d.loft(
    "mandible",
    "jaw",
    "head",
    stock,
    tint,
    [
      [at(0, -0.16, -0.16), 0, 0, "head"],
      [at(0, -0.23, 0.08), w, w * 0.38, "head"],
      [at(0, -0.24, 0.65), 0.81 * w, w * 0.27, "head"],
      [at(0, -0.19, 0.93), 0.58 * w, 0.17 * w, "head"],
      [at(0, -0.16, 1), 0, 0, "head"],
    ],
    { morph: jaw, axis: [0, 0, 1] },
  );
  d.oval(
    "lip",
    "lip",
    "mandible",
    "oral",
    rgb(0x27161a),
    at(0, -0.05, 0.52),
    [w * 0.86, w * 0.115, span * 0.46],
    "head",
    { morph: jaw },
  );
  const extend: Morph = (p, t, x) => ({
    ...jaw(p, t, x, 0),
    tongueOut_jawOpen: [
      0,
      -span * (fork ? 0.28 : 0.48) * (t > 0.76 ? 0.76 ** 3 + (t - 0.76) * 0.58 : t ** 3) +
        0.035 * w * x * x,
      span * (fork ? 1.12 : 0.62) * fade(t),
    ],
  });
  for (const j of fork ? [-1, 1] : [0]) {
    const width = w * (fork ? 0.095 : 0.54);
    d.loft(
      "tongue" + String(j + 1),
      "tongue",
      "mandible",
      "oral",
      (t, x) => mix(tongue, mul(tongue, 0.53), fade((0.25 - Math.abs(x)) * 5) * t),
      [
        [at(0, 0, 0.07), 0, 0, "head"],
        [at(0, 0.07, 0.34), width, w * 0.1, "head"],
        [at(0, 0.06, 0.66), width, w * 0.105, "head"],
        [at(j * 0.2, 0.04, 0.77), width * 0.85, w * 0.08, "head"],
        [at(j * 0.42, 0.03, 0.83), 0, 0, "head"],
      ],
      { morph: extend, axis: [0, 0, 1], sides: [16, 10, 6] },
    );
  }
  if (bite)
    for (const [s, side] of sides)
      for (let i = 0; i < 4; i++) {
        const z = 0.33 + i * 0.15,
          base = at(s * (0.73 - 0.2 * z), 0.1, z),
          h = w * (i === 3 ? 0.27 : 0.17);
        d.loft(
          side + "Fang" + String(i),
          "tooth",
          "head",
          "tooth",
          rgb(0xffefd1),
          [
            [base, 0, 0, "head"],
            [add(base, [0, -h * 0.31, 0]), 0.095 * w, 0.105 * w, "head"],
            [add(base, [0, -h, -h * 0.19]), 0, 0, "head"],
          ],
          { last: 1, sides: [8, 5, 4] },
        );
      }
}
