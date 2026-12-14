import type { Draft, Mesh, V } from "../mesh";
import { type Face, type Level, mix, ramp } from "./frame";

/**
 * @param light - Linear brightness relative to the dye.
 * @returns Slightly warm scatter. An achromatic base also keeps white
 * hair from picking up a pronounced cast from the shadowed underlayer.
 */
export function fibre(light: number): V {
  return [light, light * 0.985, light * 0.97];
}

/**
 * @param d - The same construction as the hair foundation.
 * @param f - Portrait and style controls.
 * Three interleaved ropes use phase shifts of a third of a cycle. A
 * transverse sinusoid sweeps each strand across the braid and its second
 * harmonic gives alternating over/under crossings. Where two sinusoids
 * share X at angles a and π-a, sin(2a) changes sign. A helix with a
 * simple cosine depth instead would merely twist the entire bundle.
 */
export function braid(d: Draft, f: Face): void {
  const p = f.p;
  // Gather just above the nape. The seated version shares its origin
  // with the covered tail, below the rear edge even on the field hat.
  const y0 = p.headwear === "none" ? 151 : 121;
  const span = 137 + 142 * p.hairLength;
  const width = 11 + 6 * p.hairVolume;
  d.group("hair.gather", "hair", "hair", f.pos([0, y0, -97]));
  for (const [i, name] of ["left", "centre", "right"].entries()) {
    const phase = (2 * Math.PI * i) / 3;
    /** @param v - Fraction of the way from scalp to loose tip.
     * @returns Centre of this strand in sculpt millimetres.
     */
    function path(v: number): V {
      // Four weaves over a long braid, three on a short one. Reduce the
      // centre separation at both ends so each rope enters the tie.
      const a = phase + (3 + p.hairLength) * 2 * Math.PI * v;
      const spread = width * ramp(v / 0.14) * (1 - 0.54 * v) * ramp((1 - v) / 0.14);
      const sway = p.hairWave * 21 * Math.sin(5 * v) * v;
      return [
        sway + spread * Math.sin(a),
        y0 - span * v,
        -97 - 42 * ramp(v / 0.26) + 0.54 * spread * Math.sin(2 * a),
      ];
    }
    d.part("hair.braid." + name, "hair", "hair.gather", f.pos(path(0.27)), "hair", 2, (m, lod) => {
      // At least four longitudinal samples per weave preserve the
      // crossings at distance. Four to eight sides suffice for the rope.
      m.grid(
        ([8, 6, 4] as const)[lod],
        ([38, 24, 16] as const)[lod],
        (s, v) => {
          const [x, y, z] = path(v);
          const a = 2 * Math.PI * s;
          // A gently tapered elliptical cross section covers the rear
          // skull join. A tenth of a millimetre keeps end normals finite.
          const r = width * (0.87 - 0.41 * v) * ramp((1 - v) / 0.11) + 0.1;
          const value = (0.83 + 0.16 * Math.cos(3 * a + phase)) * (1 - 0.28 * v);
          return m.vertex(
            f.pos([x + r * Math.sin(a), y, z + r * Math.cos(a)]),
            "head",
            {},
            fibre(value),
          );
        },
        true,
        true,
      );
    });
  }
}

/**
 * @param m - Same hair batch as the scalp. This group has its own hit range.
 * @param f - Cranial landmarks for a fringe.
 * @param lod - Lock count and longitudinal resolution.
 * A front fringe descends from the forehead at the selected part, with
 * staggered tips and increasing forward projection above the eyebrows.
 * These locks are wider than their root pitch so the silhouette is filled
 * even where the underlying scalp runs beneath them.
 */
export function bangs(m: Mesh, f: Face, lod: Level): void {
  const p = f.p;
  const count = ([29, 16, 9] as const)[lod];
  for (let i = 0; i < count; i++) {
    // Midpoints avoid clipping either outer half-ribbon at the temple.
    const t = (2 * (i + 0.5)) / count - 1;
    const phase = Math.sin(i * 17.79);
    const part = 1.28 * (p.hairPart - 0.5);
    const reach = 160 - 19 * p.hairLength - 9 * Math.abs(t) + 4 * phase;
    m.grid(
      2,
      ([7, 5, 3] as const)[lod],
      (u, v) => {
        const across = 2 * u - 1;
        const w = ((1 - 0.92 * ramp((v - 0.59) / 0.41)) * 1.65) / count;
        // Roots converge toward the part. A 0.10 radian swing opens a
        // small lock either side of it and a smaller jitter varies the ends.
        const a =
          mix(0.72 * t + 0.38 * part, t + 0.1 * Math.tanh(7 * (t - part)), v) +
          across * w +
          (0.13 * phase + 0.1 * p.hairWave * Math.sin(6 * v + phase)) * v;
        const y = mix(211, reach, v);
        const [x, , z] = f.shell(a, y);
        const fullness = (8 + 7 * p.hairVolume + 3 * phase) * Math.sin(Math.PI * v);
        const r = 5 + fullness + 2 * (1 - across * across);
        const at: V = [x + r * Math.sin(a), y, z + r * Math.cos(a)];
        const tone = (0.85 + 0.25 * phase - 0.26 * across * across) * (0.64 + 0.52 * v);
        return m.vertex(f.pos(at), "head", {}, fibre(tone));
      },
      false,
      true,
    );
  }
}
