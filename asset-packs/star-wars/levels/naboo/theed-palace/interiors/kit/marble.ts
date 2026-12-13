import type { GalleryMesh } from "@scenurgy/asset-sdk";
import type { Finish } from "../identity";

/** A complete sheet is two by two repeated slabs. Pitch stays physical:
 * room and column dimensions are in metres, not normalized bounding boxes. */
const repeat = 2,
  pitch = 7.6;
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
 * its normalized albedo tint. Only one small quarry tile is synthesized;
 * duplicate its bytes rather than reevaluating identical noise per slab. */
export function makeMarbleStone(
  base: RGB,
  amount: number,
  seed: number,
  paint: Finish,
  lod: 0 | 1,
) {
  const strong = paint === "vein" || paint === "field";
  const n = (strong ? 256 : 128) >> lod,
    side = n * repeat;
  const rgba = new Uint8Array(side * side * 4);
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
      // Three wavelengths (~0.95, 0.24 and 0.06 metres) warp the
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
      const calcite = clamp(1 - fissure / (lod === 0 ? 0.047 : 0.07));
      const hairline = clamp(1 - Math.abs(cloud + 0.26 * grit) / 0.056);
      const inclusion =
        amount * (0.55 * calcite + 0.21 * hairline + 0.15 * clamp(1 - fissure / 0.19));
      const shade = 1 + amount * (-0.12 + 0.26 * body + 0.22 * cloud + 0.18 * grit + 0.11 * grain);
      const offset = (y * side + x) * 4;
      for (const k of [0, 1, 2] as const) {
        const pigment = base[k] * shade;
        const value = pigment + (ochre[k] - pigment) * inclusion;
        rgba[offset + k] = Math.round(255 * clamp(value / color[k]));
      }
      rgba[offset + 3] = 255;
    }
  // Whole-period copies make mipmap generation seamless. V is clamped by
  // the SDK, so repeated slabs must exist *inside* the image as well as U.
  for (let y = 0; y < n; y++) {
    const start = y * side * 4;
    for (let i = 1; i < repeat; i++) rgba.copyWithin(start + i * n * 4, start, start + n * 4);
  }
  for (let i = 1; i < repeat; i++) rgba.copyWithin(i * n * side * 4, 0, n * side * 4);
  return { color, pixels: { width: side, height: side, rgba } };
}

/** @param positions - Flat-faced triangle/quad stream in common room metres.
 * @param normals - Actual normalized face normals, not manually marked axes.
 * @returns Unit-domain slab charts. Never apply fract() per vertex: a wall
 * spanning an integer number of tiles would interpolate a constant colour.
 * Instead put consecutive coplanar faces in one UV frame and translate its
 * origin by whole mineral periods. Adjacent charts then meet in phase. */
export function stoneChart(positions: Float32Array, normals: Float32Array): Float32Array {
  if (positions.length !== normals.length || positions.length % 3 !== 0)
    throw RangeError("Incomplete palace stone stream");
  const uv = new Float32Array((positions.length / 3) * 2);
  for (let start = 0; start < positions.length; ) {
    const nx = normals[start] ?? NaN,
      ny = normals[start + 1] ?? NaN,
      nz = normals[start + 2] ?? NaN;
    if (!Number.isFinite(nx + ny + nz) || nx * nx + ny * ny + nz * nz < 1e-8)
      throw RangeError("Invalid stone normal");
    // Drop the dominant axis. Floors use XZ; +/-X walls use ZY and +/-Z
    // walls use XY. This preserves both dimensions on risers and soffits.
    const up = Math.abs(ny) >= Math.max(Math.abs(nx), Math.abs(nz));
    const uAxis = up || Math.abs(nz) >= Math.abs(nx) ? 0 : 2,
      vAxis = up ? 2 : 1;
    let end = start,
      umin = Infinity,
      umax = -Infinity,
      vmin = Infinity,
      vmax = -Infinity;
    while (
      end < positions.length &&
      normals[end] === nx &&
      normals[end + 1] === ny &&
      normals[end + 2] === nz
    ) {
      const u = positions[end + uAxis] ?? NaN,
        v = positions[end + vAxis] ?? NaN;
      umin = Math.min(umin, u);
      umax = Math.max(umax, u);
      vmin = Math.min(vmin, v);
      vmax = Math.max(vmax, v);
      end += 3;
    }
    if (!Number.isFinite(umin + umax + vmin + vmax)) throw RangeError("Invalid stone position");
    const u0 = Math.floor(umin / pitch) * pitch,
      v0 = Math.floor(vmin / pitch) * pitch;
    // A single uninterrupted palace slab can exceed the entire chart.
    // Fit only that axis; clamping an oversized face would smear the rim.
    const du = Math.max(repeat * pitch, umax - u0),
      dv = Math.max(repeat * pitch, vmax - v0);
    for (let i = start, j = (start / 3) * 2; i < end; i += 3, j += 2) {
      uv[j] = clamp(((positions[i + uAxis] ?? 0) - u0) / du);
      uv[j + 1] = clamp(((positions[i + vAxis] ?? 0) - v0) / dv);
    }
    start = end;
  }
  return uv;
}
