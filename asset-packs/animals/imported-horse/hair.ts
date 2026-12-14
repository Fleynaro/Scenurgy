import type { Mesh, V } from "@scenurgy/asset-sdk/skinned-mesh";
import { type Anatomy, mul, rgb } from "../anatomy/shape";
import type { Fit, ImportedHorse } from "./controls";
import { weights } from "./skin";

/** @param d - Locked anatomical inventory. @param p - Fibre settings.
 * @param fit - Rest-space fit shared by the skin and its rooted locks.
 * The original mane and switch remain part of the welded body. Add only
 * the silhouette-breaking strands; no alpha overdraw or per-lock draw. */
export function hair(d: Anatomy, p: ImportedHorse, fit: Fit) {
  const dye = rgb(p.maneColor);
  function lock(
    m: Mesh,
    tail: boolean,
    i: number,
    sides: number,
    steps: number,
    path: (t: number) => V,
    width: number,
  ) {
    const value = 0.86 + 0.14 * Math.cos(i * 11.77 + p.seed);
    let pole = -1;
    m.grid(
      sides,
      steps,
      (u, t) => {
        const end = t === 0 || t === 1;
        if (end && u > 0) return pole;
        const [x, y, z] = path(t),
          angle = u * Math.PI * 2;
        const r = end ? 0 : width * (1 - t ** 1.45);
        const point: V = [x + r * Math.cos(angle) * (tail ? 1 : 0.43), y, z + r * Math.sin(angle)];
        const index = m.vertex(
          fit(point),
          weights(point, tail),
          {},
          mul(dye, value * (1 - 0.12 * t)),
        );
        if (end) pole = index;
        return index;
      },
      true,
    );
  }
  // Heights of the unsmoothed crest at 5 cm longitudinal stations.
  const crest = [1.723, 1.801, 1.867, 1.921, 1.965, 2, 2.04, 2.06, 2.08, 2.095, 2.101];
  if (p.mane > 0)
    d.part("maneLocks", "mane", "neck", fit([0, 1.86, 0.44]), "plume", 1, (m, lod) => {
      const count = lod === 0 ? 54 : 18;
      for (let i = 0; i < count; i++) {
        const f = (i + 0.5) / count,
          k = Math.floor(10 * f),
          blend = f * 10 - k,
          z = 0.25 + 0.5 * f,
          bottom = crest[k] ?? 0,
          y = bottom + ((crest[k + 1] ?? bottom) - bottom) * blend;
        const wave = Math.sin(i * 12.135 + p.seed),
          ripple = Math.cos(i * 8.33 - p.seed);
        const sign = i % 3 ? 1 : -1;
        const length = (0.095 + 0.17 * p.mane) * (1 + 0.15 * wave + 0.1 * ripple);
        lock(
          m,
          false,
          i,
          lod === 0 ? 6 : 4,
          lod === 0 ? 10 : 6,
          (t) => {
            const wrap = 1 - (1 - t) ** 3;
            return [
              sign *
                (0.014 +
                  (0.153 - 0.04 * f) * wrap +
                  0.011 * wave * t +
                  0.0046 * Math.sin(t * 9 + i)),
              y - 0.023 - length * t,
              z - 0.058 * t + 0.009 * Math.sin(t * 6 + i),
            ];
          },
          (0.011 + 0.004 * ripple) * (lod === 0 ? 1 : 1.45),
        );
      }
    });
  if (p.switch > 0)
    d.part("switchLocks", "tuft", "tail", fit([0, 0.71, -1.058]), "plume", 1, (m, lod) => {
      const count = lod === 0 ? 30 : 10;
      for (let i = 0; i < count; i++) {
        const phi = i * 2.4,
          wave = Math.sin(i * 7.18 + p.seed);
        lock(
          m,
          true,
          i,
          lod === 0 ? 6 : 4,
          lod === 0 ? 14 : 9,
          (t) => {
            const spread =
              (0.05 + 0.074 * Math.sin(Math.PI * t) ** 0.68) * (0.92 + 0.11 * p.switch);
            const rotation = phi + 0.22 * Math.sin(6 * t + i);
            return [
              Math.sin(rotation) * spread,
              1.24 - (0.89 + 0.076 * wave + 0.067 * p.switch) * t,
              -1.058 + Math.cos(rotation) * spread - 0.026 * t - 0.033 * t * t,
            ];
          },
          0.0095 + 0.003 * wave,
        );
      }
    });
}
