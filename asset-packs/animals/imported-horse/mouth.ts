import type { Mesh, V } from "@scenurgy/asset-sdk/skinned-mesh";
import { add, type Anatomy, fade, mix, mul, rgb, sides } from "../anatomy/shape";
import { eyes } from "../anatomy/face";
import type { Fit } from "./controls";
import type { Horse } from "../horses";
import type { Rim } from "./surface";

/** @param fit - The exact same scale as the head and rest packet.
 * Rotate the inferior lip about the commissure. The back few centimetres
 * taper smoothly to zero: the corners stay welded even at full aperture. */
export function openJaw(fit: Fit) {
  const pivot = fit([0, 1.641, 1.04]);
  const length = fit([0, 1.64, 1.09])[2] - fit([0, 1.64, 1.06])[2];
  return ([, y, z]: V): V => {
    const dy = y - pivot[1],
      dz = z - pivot[2];
    const angle = 0.5 * fade((dz - (length * 2) / 3) / length);
    return [
      0,
      (Math.cos(angle) - 1) * dy - Math.sin(angle) * dz,
      Math.sin(angle) * dy + (Math.cos(angle) - 1) * dz,
    ];
  };
}

/** @param d - Prepared inventory. @param fit - Calibrated landmarks.
 * @param get - Exact cut edges, ordered along the upper lip. Every open
 * edge on the import is paired with a reversed oral edge, with matching
 * sparse offsets even after material splitting. Both roof and floor meet
 * at a stationary throat instead of simply painting a dark flat slit. */
export function oralLining(d: Anatomy, fit: Fit, get: () => Rim[]) {
  const jaw = openJaw(fit),
    throat = fit([0, 1.644, 1.064]);
  const scale = (fit([0, 1.64, 1.09])[2] - fit([0, 1.64, 1.06])[2]) / 0.03;
  for (const lower of [true, false]) {
    const draw = (m: Mesh) => {
      const middle = m.weld(throat, "head", {}, rgb(0x221118));
      // Weld along each arc but not *between* opposing lips that happen to
      // coincide when closed. Otherwise the static roof inherits jawOpen.
      const cache = new Map<V, readonly [number, number]>();
      function palate(p: V) {
        const hit = cache.get(p);
        if (hit) return hit;
        const k = fade((p[2] - throat[2]) / (0.048 * scale));
        const rim = m.vertex(p, "head", lower ? { jawOpen: jaw(p) } : {}, rgb(0x4a2526));
        const q = add(mix(throat, p, 0.74), [0, (lower ? -0.012 : 0.014) * scale * k, 0]);
        const inner = m.vertex(q, "head", lower && k > 0 ? { jawOpen: jaw(q) } : {}, rgb(0x89464b));
        const pair = [rim, inner] as const;
        cache.set(p, pair);
        return pair;
      }
      for (const [a, b, c, e] of get()) {
        const [outerA, innerA] = palate(lower ? b : c);
        const [outerB, innerB] = palate(lower ? e : a);
        m.quad(outerA, outerB, innerB, innerA);
        m.tri(innerA, innerB, middle);
      }
    };
    d.part(lower ? "gum" : "palate", "lip", lower ? "mandible" : "muzzle", throat, "oral", 2, draw);
  }
}

/** @param d - Same head as the shell. @param p - User controls.
 * @param fit - Scale once in metres. Incisors sit inside the ridges, not
 * on top of a solid muzzle. Extension is modulated by the open-jaw track. */
export function face(d: Anatomy, p: Horse, fit: Fit) {
  const s = (p.height / 1.5) * p.headSize,
    jaw = openJaw(fit);
  eyes(
    d,
    fit([0.108 + 0.046 * (p.eyeSpacing - 1), 1.939, 0.918]),
    0.021 * s * p.eyeSize,
    rgb(p.iris),
    mix(rgb(p.dark), rgb(p.base), 0.23),
    "fur",
    0.688,
  );
  for (const [sign, side] of sides) {
    d.oval(
      side + "Nostril",
      "nostril",
      "muzzle",
      "nose",
      rgb(0x21171a),
      fit([sign * 0.054, 1.717, 1.13]),
      mul([0.014, 0.021, 0.018], s),
      "head",
    );
    for (let i = 0; i < 3; i++) {
      const x = sign * (0.0048 + 0.0096 * i);
      for (const lower of [false, true]) {
        const z = (lower ? 1.125 : 1.137) - i * i * 0.0018;
        const y = 1.635 + 0.185 * (z - 1.01) + (lower ? -0.0075 : 0.0085);
        const id = side + (lower ? "Lower" : "Upper") + "Incisor" + String(i + 1);
        d.oval(
          id,
          "tooth",
          lower ? "mandible" : "muzzle",
          "tooth",
          rgb(0xe4d5ab),
          fit([x, y, z]),
          mul([0.005, 0.011, 0.006], s),
          "head",
          {
            ...(lower ? { morph: (point: V) => ({ jawOpen: jaw(point) }) } : {}),
            last: 1,
            sides: [10, 6, 4],
            steps: [1, 1, 1],
          },
        );
      }
    }
  }
  const tongue = rgb(p.tongue);
  d.loft(
    "tongue1",
    "tongue",
    "mandible",
    "oral",
    (t, x) => mix(tongue, mul(tongue, 0.6), fade((0.18 - Math.abs(x)) * 6) * t),
    [
      [fit([0, 1.642, 1.061]), 0, 0, "head"],
      [fit([0, 1.644, 1.08]), 0.032 * s, 0.011 * s, "head"],
      [fit([0, 1.648, 1.101]), 0.036 * s, 0.013 * s, "head"],
      [fit([0, 1.652, 1.115]), 0.023 * s, 0.009 * s, "head"],
      [fit([0, 1.653, 1.119]), 0, 0, "head"],
    ],
    {
      axis: [0, 0, 1],
      morph: (point, t) => ({
        jawOpen: jaw(point),
        tongueOut_jawOpen: mul([0, -0.044 * t * t, 0.115 * fade(t)], s),
      }),
    },
  );
}
