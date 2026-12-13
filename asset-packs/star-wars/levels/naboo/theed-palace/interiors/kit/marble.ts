import { metricChart } from "../../../../shared/metric-uv";
import type { GalleryMesh } from "@scenurgy/asset-sdk";
import type { Finish } from "../identity";

/** One continuous stock across every face. Older clamped samplers used
 * four copies of the same 256² slab in a 512² image. A metric repeat now
 * spends that same memory on 512² distinct samples at 100 px/m. */
const pitch = 5.12;
type RGB = GalleryMesh["color"];
/** @param n - Scalar radiance factor. @returns Saturated interpolation weight. */
const clamp = (n: number) => Math.max(0, Math.min(1, n));
/** @param seed - World material seed. @param x - Lattice column. @param y - Lattice row.
 * @returns Deterministic value noise in [-1,1] without shared random state. */
function noise(seed: number, x: number, y: number) {
  let v = seed ^ Math.imul(x, 0x85ebca6b) ^ Math.imul(y, 0xc2b2ae35);
  v = Math.imul(v ^ (v >>> 16), 0x7feb352d);
  v = Math.imul(v ^ (v >>> 15), 0x846ca68b);
  return ((v ^ (v >>> 16)) >>> 0) / 0x7fffffff - 1;
}
/** @param seed - Independent layer key. @param u - Periodic slab coordinate.
 * @param v - Second periodic coordinate. @param scale - Power-of-two lattice.
 * @returns C¹ interpolated noise. Mask *lattice indices* rather than the
 * warped position so the exact same smooth feature crosses each seam. */
function field(seed: number, u: number, v: number, scale: number) {
  const x = u * scale,
    y = v * scale,
    i = Math.floor(x),
    j = Math.floor(y),
    mask = scale - 1;
  const a = x - i,
    b = y - j,
    s = a * a * (3 - 2 * a),
    t = b * b * (3 - 2 * b);
  const w = noise(seed, i & mask, j & mask),
    e = noise(seed, (i + 1) & mask, j & mask);
  const p = noise(seed, i & mask, (j + 1) & mask),
    q = noise(seed, (i + 1) & mask, (j + 1) & mask);
  return (w + (e - w) * s) * (1 - t) + (p + (q - p) * s) * t;
}
/** @param base - Inspector pigment. @param amount - Palette-weighted contrast.
 * @param seed - Stable stone seed. @param paint - Physical finish identity.
 * @param lod - Near or middle. @returns One mip-ready periodic image plus
 * its normalized albedo tint. One atlas is shared across all fitted
 * rooms that use the same physical stock. No light or camera inputs. */
export function makeMarbleStone(
  base: RGB,
  amount: number,
  seed: number,
  paint: Finish,
  lod: 0 | 1,
) {
  const strong = paint === "vein" || paint === "field";
  const n = (strong ? 512 : 256) >> lod;
  const rgba = new Uint8Array(n * n * 4);
  // Different lithologies should never have coincident cracks. Their
  // addresses depend on the finish and seed, not mesh order or draw count.
  let key = seed;
  for (let i = 0; i < paint.length; i++) key = Math.imul(key ^ paint.charCodeAt(i), 16777619);
  const ochre: RGB = [1, 0.91, 0.72];
  const bright = (channel: number) => channel + amount * 0.7 * (1 - channel);
  const color: RGB = [bright(base[0]), bright(base[1]), bright(base[2])];
  for (let y = 0; y < n; y++)
    for (let x = 0; x < n; x++) {
      const u = (x + 0.5) / n,
        v = (y + 0.5) / n;
      // Three wavelengths (~0.64, 0.16 and 0.04 metres) warp the
      // calcite. Independent horizontal and vertical fields keep the
      // fractures from resolving into parallel lines on a column.
      const dx =
        0.069 * field(key, u, v, 8) +
        0.021 * field(key + 1, u, v, 32) +
        0.007 * field(key + 2, u, v, 128);
      const dy =
        0.048 * field(key + 3, u, v, 8) +
        0.017 * field(key + 4, u, v, 32) +
        0.006 * field(key + 5, u, v, 128);
      const a = u + dx,
        b = v + dy,
        body = field(key + 6, a, b, 8),
        cloud = field(key + 7, a, b, 16);
      const grit = field(key + 8, a, b, 64),
        grain = field(key + 9, u, v, 128);
      const fissure = Math.abs(0.51 * body + 0.33 * cloud + 0.15 * grit + 0.045 * grain);
      // A soft aureole under a narrow ridge produces uneven, branching
      // veins. Middle LOD widens the ridge instead of losing it to aliasing.
      const calcite = clamp(1 - fissure / (lod === 0 ? 0.042 : 0.067));
      // A narrow secondary seam follows the local crystal field, not the
      // silhouette of a light. Keep the finest step below Nyquist in the
      // middle stock; the sampler handles further distance filtering.
      const hairline = clamp(
        1 - Math.abs(cloud + 0.26 * grit + 0.048 * grain) / (lod === 0 ? 0.034 : 0.06),
      );
      const inclusion =
        amount * (0.61 * calcite + 0.29 * hairline + 0.11 * clamp(1 - fissure / 0.19));
      const shade = 1 + amount * (-0.12 + 0.26 * body + 0.22 * cloud + 0.18 * grit + 0.11 * grain);
      const offset = (y * n + x) * 4;
      for (const k of [0, 1, 2] as const) {
        const pigment = base[k] * shade;
        const value = pigment + (ochre[k] - pigment) * inclusion;
        rgba[offset + k] = Math.round(255 * clamp(value / color[k]));
      }
      rgba[offset + 3] = 255;
    }
  return {
    color,
    pixels: { width: n, height: n, rgba, grain: 0.58, repeatV: true as const },
  };
}

/** @param positions - Flat-faced triangle/quad stream in common room metres.
 * @param normals - Actual normalized face normals, not manually marked axes.
 * @returns A signed two-axis chart; adjacent walls use the same metric. */
export function stoneChart(positions: Float32Array, normals: Float32Array): Float32Array {
  return metricChart(positions, normals, pitch);
}
