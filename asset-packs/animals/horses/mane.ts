import type { V } from "@scenurgy/asset-sdk/skinned-mesh";
import { add, type Anatomy, mix, mul, rgb, sub } from "../anatomy/shape";
import type { Horse } from "./index";

/** @param d - Native skin draft. @param p - Editable length, volume and colour.
 * @param base - Withers. @param crest - Raised midpoint. @param poll - Skull.
 * @param width - Shoulder half-width. Match the dorsal edge of the same
 * three anatomical rings as the neck. The roots sink inside the coat; the
 * offside tips remain free. Never generate strand meshes or extra draws. */
export function maneFall(d: Anatomy, p: Horse, base: V, crest: V, poll: V, width: number) {
  const h = p.height,
    hair = rgb(p.maneColor);
  // Approximate the upward normal by rotating the neck tangent in YZ.
  // The crest narrows from the shoulder through the neck to the ears.
  const delta = sub(poll, base),
    distance = Math.hypot(delta[1], delta[2]);
  const normal: V = [0, delta[2] / distance, -delta[1] / distance];
  const edge = (c: V, size: number) => add(c, mul(normal, size * h));
  const a = edge(base, 0.217),
    b = edge(crest, 0.102 + 0.055 * p.throat),
    c = edge(poll, 0.082);
  // Interpolate a quadratic Bezier through the actual crest, so that
  // changing neck length, arch or throat depth does not expose a bare gap.
  const handle = sub(mul(b, 2), mul(add(a, c), 0.5));
  const curve = (t: number) => mix(mix(a, handle, t), mix(handle, c, t), t);
  const volume = (0.016 + 0.027 * p.crest) * h;
  d.loft(
    "mane.crest",
    "mane",
    "neck",
    "fur",
    hair,
    [
      [add(a, mul(normal, -0.047 * h)), 0, 0, "neck"],
      [curve(0.21), volume, 0.93 * volume, "neck"],
      [curve(0.48), volume, volume, "neck"],
      [curve(0.79), volume * 0.86, volume, "neck"],
      [c, volume * 0.56, volume * 0.51, "head"],
      [poll, 0, 0, "head"],
    ],
    { axis: delta, sides: [10, 8, 6], steps: [4, 2, 1] },
  );
  // A few thick ribbons support the silhouette at distance. Finer broken
  // tips vary their lean and reach while sharing the same pigment/skin.
  const spine = sub(mul(crest, 2), mul(add(base, poll), 0.5));
  const shoulder = (t: number) => mix(mix(base, spine, t), mix(spine, poll, t), t);
  const guide: V = [0, delta[1] / distance, delta[2] / distance];
  for (let i = 0; i <= 42; i++) {
    const t = 0.071 + (i * 0.929) / 42;
    const wave = Math.sin(i * 7.18 + p.seed),
      curl = Math.cos(i * 11.57 - p.seed);
    const fine = i % 3 !== 0;
    const reach = (0.37 + p.mane * 2.078) * (0.96 + 0.146 * wave + 0.182 * curl);
    const spread = volume * (fine ? 0.285 : 0.865) * (0.85 + 0.15 * wave);
    // Follow the changing elliptical cross-section as a lock falls:
    // grow out of the ridge, bend around the flank and drift rearwards.
    // Sampling on the neck rather than in free space keeps pointed wisps
    // exposed, including a pony with a broad, short and steep neck.
    const at = (fraction: number, bulge: number): V => {
      const drift = (0.073 + 0.133 * p.mane) * fraction * (1 + 0.271 * wave + 0.139 * curl);
      const u = t - drift,
        centre = shoulder(u),
        crown = sub(curve(u), centre);
      const arc = reach * fraction,
        wavelet = Math.sin(8 * fraction + i) * 0.044 * fraction;
      const radius = width * (0.988 - 0.493 * u);
      const lateral = radius * (1.145 + wavelet + 0.072 * curl) * Math.sin(arc);
      return add(add(centre, mul(crown, (1.127 + wavelet) * Math.cos(arc))), [
        lateral,
        bulge * volume,
        -0.44 * bulge * volume,
      ]);
    };
    // Only the short roots follow a head turn fully. Combing the longer
    // tips onto the neck prevents a rigid pendant when the poll yaws.
    const root = curve(t),
      start = t > 0.752 ? "head" : "neck",
      middle = t > 0.874 ? "head" : "neck",
      end = "neck";
    d.loft(
      "mane." + String(i),
      "mane",
      "neck",
      "fur",
      mul(hair, 0.829 + 0.192 * wave + 0.127 * curl),
      [
        [add(root, mul(normal, -volume)), 0, 0, start],
        [at(0.067, -0.08), spread, spread * 0.64, start],
        [at(0.34, 0), spread * 0.923, spread * 0.52, middle],
        [at(0.58, 0.063 * curl), spread * 0.712, spread * 0.39, end],
        [at(0.845, 0.071 * wave), spread * 0.413, spread * 0.22, end],
        [at(1, 0.122 * wave), 0, 0, end],
      ],
      {
        last: i % 6 === 0 ? 2 : fine ? 0 : 1,
        width: guide,
        sides: fine ? [4, 4, 4] : [7, 6, 4],
        steps: [2, 1, 1],
      },
    );
  }
}
