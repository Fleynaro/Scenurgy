import type { Draft, V } from "../mesh";
import { border } from "./apertures";
import { expressions, point } from "./expression";
import { type Face, mix } from "./frame";
import { segments } from "./shell";

/**
 * @param d - Output tree.
 * @param f - Neutral landmarks.
 * The two dental arches face the lip seam and recede into the cheeks. Gentle
 * scalloping and vertex tint indicate tooth divisions without treating teeth
 * as detachable entities. The lower arch travels with the jaw.
 */
function teeth(d: Draft, f: Face): void {
  for (const line of [-1, 1] as const) {
    const name = line > 0 ? "upper" : "lower";
    d.part(
      "mouth." + name + ".teeth",
      "teeth",
      "mouth",
      f.pos([0, f.mouth + line * 7, 83 + f.projection(0, f.mouth)]),
      "enamel",
      2,
      (m, lod) => {
        m.grid(
          ([32, 16, 8] as const)[lod],
          ([3, 2, 1] as const)[lod],
          (s, v) => {
            const t = s * 2 - 1,
              u = t * f.lips;
            const groove = (1 + Math.cos(16 * Math.PI * s)) * 0.5;
            const y = f.mouth + line * (0.65 + 9 * v + 1.1 * t * t + 0.47 * groove);
            const x = f.skin(u, f.mouth)[0],
              // Keep the arcade rigid in height. Sampling the muzzle
              // along the lip seam preserves a swept-back row of molars.
              z = 86 - 10 * t * t - 0.8 * groove - 0.85 * v + f.projection(u, f.mouth);
            const light = 0.88 - 0.18 * groove - 0.23 * v - 0.19 * t * t;
            return point(m, f, [x, y, z], u, { jaw: line > 0 ? 0 : 1 }, [light, light, light]);
          },
          false,
          line < 0,
        );
      },
    );
  }
}

/**
 * @param d - Construction tree.
 * @param f - Neutral landmarks.
 * A recessed oral cavity, tongue and upper/lower arches lie behind the
 * mobile vermilion. With the lips closed these retain their geometry but
 * only the foremost surface can be visible in an optical query.
 */
export function mouth(d: Draft, f: Face): void {
  const at = f.pos(f.skin(0, f.mouth));
  d.part("mouth", "mouth", "head", at, "recess", 2, (m, lod) => {
    m.grid(([18, 12, 6] as const)[lod], ([4, 2, 1] as const)[lod], (s, v) => {
      const t = s * 2 - 1,
        u = t * f.lips * 1.21;
      const y = f.mouth + mix(-14, 13, v);
      return point(m, f, [f.skin(u, f.mouth)[0], y, 66 - 7 * t * t + f.projection(u, f.mouth)], u, {
        jaw: 1 - v,
      });
    });
  });
  for (const line of [-1, 1] as const) {
    const id = line === 1 ? "mouth.upper" : "mouth.lower";
    d.part(id, "lip", "mouth", at, "lip", 2, (m, lod) => {
      m.grid(
        segments(f, lod, 0),
        ([4, 3, 2] as const)[lod],
        (s, v) => {
          const a = border(f, 0, line, -Math.cos(Math.PI * s), v);
          return point(m, f, a.at, a.u, a.muscle, a.tint);
        },
        false,
        line < 0,
      );
    });
  }
  teeth(d, f);
  const centre: V = [0, f.mouth - 5.8, 69 + f.projection(0, f.mouth)];
  d.part("mouth.tongue", "tongue", "mouth", f.pos(centre), "tongue", 2, (m, lod) => {
    m.ellipsoid(
      f.pos(centre),
      f.delta([13, 4.6, 13]),
      ([16, 10, 7] as const)[lod],
      ([8, 5, 3] as const)[lod],
      "head",
      (p) => {
        const x = p[0] / f.k,
          z = p[2] / (f.k * f.depth);
        // Express protrusion relative to the translated 26 mm tongue.
        return expressions(f, [x, centre[1], z], x, {
          jaw: 0.71,
          tongue: (z - (centre[2] - 13)) / 26,
        });
      },
    );
  });
}
