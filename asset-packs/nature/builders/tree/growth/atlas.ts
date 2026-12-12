import type { Growth } from "./controls";
import { noise, sat, tau } from "./arbor";

/** One raw image accompanies a stock, regardless of instance count.
 * Top-left is opaque bark. Three other quadrants are spray silhouettes.
 * Neutral RGB lets independent vertex/instance pigments share one atlas. */
export interface TreeAtlas {
  /** Width and height in texels, always a power of two. */ readonly side: number;
  /** Row zero is v=0. Leaves write alpha 255, gaps are zero. */ readonly pixels: Uint8Array;
}
export const treeCutoff = 0.34;

/** @param p - Shape. @param side - 512 for inspection; 256 for woodland.
 * @returns An owned mip-friendly sRGB atlas, entirely worker-side. */
export function treeAtlas(p: Growth, side: 256 | 512 = 512): TreeAtlas {
  if (![256, 512].includes(side)) throw Error("Unsupported tree atlas resolution");
  const pixels = new Uint8Array(side * side * 4),
    n = side / 2;
  // Neutral fringe keeps bilinear filtering from adding black leaf edges.
  pixels.fill(193);
  for (let i = 3; i < pixels.length; i += 4) pixels[i] = 0;
  const write = (x: number, y: number, value: number) => {
    const i = 4 * (x + y * side);
    pixels[i] = pixels[i + 1] = pixels[i + 2] = Math.round(255 * sat(value));
    pixels[i + 3] = 255;
  };
  // Warped fibres give way to fine fractured furrows. A separate horizontal
  // field produces lenticels independently of vertical fissuring.
  for (let y = 0; y < n; y++) {
    const v = y / n;
    for (let x = 0; x < n; x++) {
      const u = x / n,
        warp = 0.018 * Math.sin(41 * u + 14 * v) + 0.009 * Math.sin(21 * u - 37 * v);
      const strip = (u + warp) * 36;
      const pulse = Math.abs(Math.sin(strip * Math.PI + 0.45 * Math.sin(v * 67)));
      const band = Math.floor(v * 76 + Math.sin(16 * u) * 0.32);
      const fleck = noise(p.seed, Math.floor(10 * u + noise(39, band, 8)), band);
      const grain = noise(p.seed, x, y);
      const lenticel = fleck > 0.89 ? 0.72 + 0.18 * grain : fleck * 0.1;
      const fissure = (1 - pulse) ** 3 * (0.65 + 0.34 * grain);
      const fibre = noise(p.seed, Math.floor(strip * 4), Math.floor(v * 9));
      write(
        x,
        y,
        0.98 -
          0.09 * grain -
          p.barkBands * lenticel -
          (p.barkGrain * 0.85 + p.age * 0.15) * (0.29 * fibre + 0.56 * fissure),
      );
    }
  }
  if (!p.leafDensity) return { side, pixels };
  const scale = n / 256;
  for (let tile = 1; tile < 4; tile++) {
    const ox = (tile % 2) * n,
      oy = Math.floor(tile / 2) * n;
    /** @param x - Blade base U. @param y - Blade base V. @param a -
     * Rotation, zero grows upward. @param length - Tip distance.
     * @param width - Cross-axis half-width. @param shade - Value.
     * @param blade - False for twigs. Invert the oriented bounding box
     * per texel, then carve lobes and highlight the central vein. */
    const stroke = (
      x: number,
      y: number,
      a: number,
      length: number,
      width: number,
      shade: number,
      blade: boolean,
    ) => {
      const dx = Math.sin(a),
        dy = Math.cos(a),
        w = Math.max(width, 0.59 / scale);
      const x0 = Math.max(3, Math.floor(scale * (x + Math.min(0, length * dx) - w)));
      const x1 = Math.min(n - 4, Math.ceil(scale * (x + Math.max(0, length * dx) + w)));
      const y0 = Math.max(3, Math.floor(scale * (y + Math.min(0, length * dy) - w)));
      const y1 = Math.min(n - 4, Math.ceil(scale * (y + Math.max(0, length * dy) + w)));
      for (let j = y0; j <= y1; j++)
        for (let i = x0; i <= x1; i++) {
          const u = (i + 0.5) / scale - x,
            v = (j + 0.5) / scale - y;
          const t = (u * dx + v * dy) / length;
          if (t < 0 || t > 1) continue;
          const across = Math.abs(u * dy - v * dx) / w;
          const outline = blade
            ? (4 * t * (1 - t)) ** (0.26 + 0.53 * p.leafPoint) *
              (1 - p.lobes * 0.31 * Math.sin(10 * Math.PI * t) ** 2)
            : 1 - 0.55 * t;
          if (across > outline) continue;
          write(
            ox + i,
            oy + j,
            shade * (blade ? 0.91 + 0.085 * t + 0.1 * Number(across < 0.075) : 1),
          );
        }
    };
    // Rosettes, radial needle trains and paired long leaflets are continuous
    // components; blending two shape vectors never switches a species key.
    const rnd = (k: number) => noise(p.seed, tile + 908, k);
    const frond = p.pinnate,
      spiky = p.needle,
      woody = (1 - frond) * (1 - spiky);
    const count = Math.round(11 + tile * 2 + frond * 21 + spiky * 8);
    const bend = (rnd(9) - 0.5) * 0.16;
    stroke(128, 3, bend, 235, 2.25, 0.51, false);
    for (let i = 0; i < count; i++) {
      const f = (i + 0.3) / count;
      const x = 128 + 225 * f * Math.sin(bend),
        y = 5 + 221 * f * Math.cos(bend);
      const a = (i % 2 === 0 ? 1 : -1) * (0.76 + 0.47 * frond + 0.52 * rnd(i + 16) - 0.44 * f);
      const arm =
        (55 + 52 * Math.sin(Math.PI * f)) * (0.82 + 0.23 * rnd(i + 55)) * (1 - 0.56 * f ** 4);
      const dx = Math.sin(a),
        dy = Math.cos(a);
      stroke(x, y, a, arm, 1.18, 0.63, false);
      if (frond > 0)
        stroke(
          x,
          y,
          a,
          arm * 1.09,
          6.2 * frond * (0.55 + p.leafWidth) * p.leafSize,
          0.77 + 0.21 * rnd(i + 46),
          true,
        );
      const blades = Math.round(2 + 14 * woody + 29 * spiky);
      for (let j = 0; j < blades; j++) {
        const k = 128 + 48 * i + j,
          g = (j + 0.25 * rnd(k + 2000)) / blades;
        const length = (13 + 11 * rnd(k)) * p.leafSize * (1 + 0.31 * spiky) * (1 - 0.5 * frond);
        const orientation = a + (j % 2 === 0 ? 1 : -1) * (0.41 + 0.88 * rnd(k + 4000));
        const width = length * (0.059 + 0.43 * p.leafWidth) * (1 - 0.24 * spiky);
        const tx = x + arm * g * dx,
          ty = y + arm * g * dy;
        stroke(tx, ty, orientation, length, width, 0.64 + 0.36 * rnd(k + 6000), true);
        if (p.blossom > 0 && rnd(k + 8000) < p.blossom * 0.67) {
          for (let l = 0; l < 5; l++)
            stroke(tx, ty, (tau * l) / 5, 9, 4.6, 0.85 + 0.15 * rnd(k + l + 10000), true);
        }
      }
    }
  }
  return { side, pixels };
}
