import type { GalleryMesh, GalleryTextureQuality } from "@scenurgy/asset-sdk";
import type { AatControls } from "./parameters";

/** Shared color-only atlas: one stock deck, four paint responses. Every
 * quadrant covers the complete 8 × 10 metre plan. A four-texel extension
 * keeps sampling on the same pigment at all usable mip levels. */
const guard = 4;
const limit = (v: number) => Math.max(0, Math.min(1, v));
type RGB = readonly [number, number, number];
type Role = 0 | 1 | 2 | 3;
type Range = NonNullable<GalleryMesh["surfaces"]>[number];
const bias: RGB = [0.024, 0.006, -0.009];
const alloy: RGB = [200, 198, 184];
const deposit: RGB = [0.67, 0.45, 0.35];
const rgb = (n: number): RGB => [(n >>> 16) & 255, (n >>> 8) & 255, n & 255];

function hash(x: number, y: number, seed: number) {
  let n = Math.imul(x, 0x1f123bb5) ^ Math.imul(y, 0x49545edb) ^ Math.imul(seed, 0xb579c0b1);
  n = Math.imul(n ^ (n >>> 15), 0x27d4eb2d);
  return ((n ^ (n >>> 16)) >>> 0) / 4294967296;
}
/** Blend values, not visible cells. Interpolate quintic weights to avoid
 * checker edges in specular views. Fractional rotations are applied by
 * callers where it is important for two independent fields not to align. */
function field(x: number, y: number, salt: number) {
  const i = Math.floor(x),
    j = Math.floor(y);
  const u = x - i,
    v = y - j;
  const s = u * u * u * (u * (u * 6 - 15) + 10),
    t = v * v * v * (v * (v * 6 - 15) + 10);
  const left = hash(i, j, salt) * (1 - t) + hash(i, j + 1, salt) * t;
  const right = hash(i + 1, j, salt) * (1 - t) + hash(i + 1, j + 1, salt) * t;
  return left * (1 - s) + right * s;
}
/** Measured shell edge from the eight visible front sectors. These are
 * positions in the neutral frame, not a photograph or captured pigment.
 * Interpolate across the mirrored skirt so damage can follow the curved
 * outer seam instead of a literal ellipse that misses its shoulders.
 */
const lip = [
  [0, 4.884],
  [0.563, 4.802],
  [1.143, 4.598],
  [1.43, 4.483],
  [1.852, 4.361],
  [2.137, 4.2],
  [2.36, 3.97],
  [2.664, 3.685],
  [3.102, 3.237],
  [3.351, 2.89],
  [3.594, 2.51],
  [3.91, 1.88],
] as const;
/** @returns signed metres behind the surveyed leading edge. */
function depth(x: number, z: number) {
  const across = Math.abs(x);
  let a = lip[0] as readonly [number, number];
  for (const b of lip) {
    if (across <= b[0]) {
      const t = b[0] === a[0] ? 0 : (across - a[0]) / (b[0] - a[0]);
      return a[1] + (b[1] - a[1]) * t - z;
    }
    a = b;
  }
  return a[1] - z;
}

export function paintAtlas(p: AatControls, quality: GalleryTextureQuality) {
  const size = { eco: 128, standard: 256, hd: 512, ultra: 1024 }[quality];
  const rgba = new Uint8Array(size * size * 4);
  const half = size / 2,
    pitch = 3.2 / p.pitch,
    span = half - guard * 2 - 1;
  const base = rgb(p.shellTint),
    trim = rgb(p.trimTint);
  for (let j = 0; j < size; j++) {
    const skirt = j >= half;
    const z = 10 * limit(((j % half) - guard) / span) - 5;
    for (let i = 0; i < size; i++) {
      const x = 8 * limit(((i % half) - guard) / span) - 4;
      const secondary = i >= half;
      const color = secondary ? trim : base;
      const salt = p.seed + (skirt ? 31 : 0);
      const mottling = field(x * 0.62 * pitch + z * 0.16, z * 0.59 * pitch - x * 0.19, salt) - 0.5;
      const grit = hash(i % half, j % half, salt + 4) - 0.5;
      const d = skirt ? depth(x, z) : 1;
      const front = limit((z - 1.4) / 1.28);
      // Stretch pigment residue tangentially, not across the face.
      // A second coherent field moves the scratch band inwards and out
      // within a narrow interval of the measured lip.
      const phase = x + 0.31 * (z - 2.6);
      const streak = skirt ? field(phase * 1.31 + d * 0.13, d * 13.7, salt + 81) : 0;
      const spread = skirt ? field(phase * 2.03, d * 2.43, salt + 15) : 0;
      const offset = 0.064 + 0.16 * spread;
      const band = limit(1 - Math.abs(d - offset) / (0.32 + 0.21 * spread));
      const broken = 0.13 + 0.47 * streak + 0.4 * limit((spread - 0.21) * 1.9);
      const fine = skirt ? field(phase * 3.2 + d * 0.66, d * 33.4, salt + 112) : 0;
      // Dirt has no uniform visible outline. The rim carries overlapping
      // brown/black scuffs; the upper plate remains sparsely mottled.
      const dust =
        p.dirt * front * band * (secondary ? 1.33 : 1.15) * broken * (0.48 + 0.62 * fine);
      const whisper = field(x * 0.29 + z * 0.84, z * 0.43 - x * 0.64, salt + 8) - 0.5;
      const tone =
        (secondary ? 0.91 : 0.925) +
        (mottling * 0.08 + whisper * 0.032) * p.variation +
        grit * 0.017 -
        dust;
      const pit = field(x * 15.73 + z * 3.19, z * 19.11 - x * 2.43, salt + 49);
      const cluster = field(x * 3.23 + z * 0.31, z * 3.14 - x * 0.37, salt + 15);
      const lipOnly = limit(1 - Math.abs(d - 0.092) / 0.17);
      const hard = limit((pit + cluster * 0.35 - 1.087) * 12);
      const scuff = skirt ? hard * lipOnly * front * limit(p.wear * 2.12) : 0;
      const pin = skirt ? 0 : limit((pit + cluster * 0.21 - 1.158) * 7) * p.wear * 0.32;
      const at = (i + j * size) * 4;
      for (const k of [0, 1, 2] as const) {
        const warm = bias[k];
        const substrate = alloy[k];
        const stain = deposit[k];
        const paint = color[k] * (tone + warm - pin) + 26 * dust * stain;
        rgba[at + k] = Math.round(255 * limit((paint + (substrate - paint) * scuff) / 255));
      }
      rgba[at + 3] = 255;
    }
  }
  return { rgba, width: size, height: size };
}

/** Atlas roles follow actual stock ranges. Skirt dirt does not bleed
 * onto the body, and none of the closed hatch UVs change when it opens. */
function protectedRole(r: Range, base: boolean): Role {
  const skirt = r.part.startsWith("aat.skirt.") || r.part === "aat.body.apron";
  return skirt ? (base ? 2 : 3) : base ? 0 : 1;
}
export function coordinates(m: GalleryMesh, p: AatControls, size: number) {
  const names = m.material.split(".");
  const base = ["shell", "faded", "detail"].includes(names.at(-1) ?? "");
  const uv = new Float32Array((m.positions.length / 3) * 2);
  const tint = new Float32Array((m.positions.length / 3) * 4);
  const sx = p.scale * p.width,
    sy = p.scale * p.height,
    sz = p.scale * p.length;
  const half = size / 2,
    span = half - guard * 2 - 1;
  const detail = names.at(-1) === "detail" ? 0.92 : 1;
  for (const run of m.surfaces ?? []) {
    const tile = protectedRole(run, base);
    for (let i = run.firstIndex; i < run.firstIndex + run.indexCount; i++) {
      const j = m.indices[i] ?? NaN;
      const x = (m.positions[j * 3] ?? NaN) / sx,
        y = (m.positions[j * 3 + 1] ?? NaN) / sy,
        z = (m.positions[j * 3 + 2] ?? NaN) / sz;
      const top = m.normals?.[j * 3 + 1] ?? 1;
      // Map the high shoulders continuously around the body. Planar
      // mapping on the skirt preserves the single curved abrasion.
      const u = tile >= 2 ? x : 2.1 * Math.atan2(x, Math.max(y - 0.1, 0.1));
      uv[j * 2] = (guard + 0.5 + (tile & 1) * half + span * limit((u + 4) / 8)) / size;
      uv[j * 2 + 1] = (guard + 0.5 + (tile >> 1) * half + span * limit((z + 5) / 10)) / size;
      // Lower upright metal retains more dirt than the upward crown.
      // This represents pigment exposure, not baked AO or shadowing.
      const dark =
        tile >= 2
          ? p.dirt * 0.16 * limit((0.89 - y) / 0.45) * (0.48 + 0.52 * (1 - Math.abs(top)))
          : 0;
      tint[j * 4] = detail * (1 - dark * 0.82);
      tint[j * 4 + 1] = detail * (1 - dark);
      tint[j * 4 + 2] = detail * (1 - dark);
      tint[j * 4 + 3] = 1;
    }
  }
  return { uv, colors: tint };
}
