import type { GalleryTextureQuality, GalleryModel } from "@scenurgy/asset-sdk";
import type { GalleryFinish } from "@scenurgy/asset-sdk/gallery-provider";
import type { Controls } from "./parameters";

export const paints = ["enamel", "tube", "steel", "hinge", "recess", "lens"] as const;
export type Paint = (typeof paints)[number];
const wrap = (v: number) => v - Math.floor(v);
const clamp = (v: number) => Math.min(1, Math.max(0, v));
const mix = (a: number, b: number, u: number) => a + (b - a) * u;
/** @param x - Feature ID or pixel column. @param y - Row or ornament.
 * @param seed - Stable palette key. @returns Hash variate in [0,1). */
export function tone(x: number, y: number, seed: number) {
  let n = Math.imul(x, 0x9e3779b1) ^ Math.imul(y, 0x85ebca6b) ^ Math.imul(seed + 1, 0xc2b2ae35);
  n = Math.imul(n ^ (n >>> 16), 0x7feb352d);
  n = Math.imul(n ^ (n >>> 15), 0x846ca68b);
  return ((n ^ (n >>> 16)) >>> 0) / 4294967296;
}
/** @param p - Coating recipe. @param paint - Bath applied to one stock.
 * @returns Material values. White prevents double tint on absolute charts. */
export function swatch(p: Controls, paint: Paint): GalleryFinish {
  if (paint === "lens") return { rgb: p.lens, roughness: 0.18, emission: p.glow };
  if (paint === "recess") return { rgb: p.recess, roughness: 0.79 };
  if (paint === "steel" || paint === "hinge")
    return {
      rgb: p[paint],
      metallic: paint === "steel" ? 0.63 : 0.48,
      roughness: 0.57 - 0.21 * p.gloss + 0.17 * p.wear,
    };
  return {
    rgb: 0xffffff,
    metallic: paint === "tube" ? 0.46 : 0.28,
    roughness: 0.68 + 0.08 * p.wear - 0.4 * p.gloss,
    clearFinish: 0.33 * p.gloss,
  };
}
/** @param x - Fractional tile x. @param y - Fractional tile y.
 * @param n - Number of columns. @param m - Number of rows. @param seed - Palette.
 * @returns Seamless, bilinearly filtered weathering field in [0,1]. */
function field(x: number, y: number, n: number, m: number, seed: number) {
  const i = Math.floor(x * n),
    j = Math.floor(y * m),
    u = wrap(x * n),
    v = wrap(y * m);
  const a = (i + 1) % n,
    b = (j + 1) % m;
  return mix(
    mix(tone(i, j, seed), tone(a, j, seed), u),
    mix(tone(i, b, seed), tone(a, b, seed), u),
    v,
  );
}
/** @param p - Paint controls. @param size - Mipmap-safe extent.
 * @param orb - Latitude panels vs axial tubes. @returns Procedural, light-
 * independent albedo with primer, grit, rivets, masked red bands and rust.
 * There is no camera term, imported scratch mask or simulated shadow. */
function chart(p: Controls, size: number, orb: boolean) {
  const rgba = new Uint8Array(size * size * 4),
    seed = p.seed + (orb ? 23 : 87);
  const pigment = orb ? p.enamel : p.steel;
  for (let j = 0; j < size; j++) {
    const v = (j + 0.5) / size;
    const cell = Math.floor(v * 6),
      phase = 0.5 + (tone(cell, 3, seed) - 0.5) * 0.27;
    const circumference = cell === 0 || cell === 5 ? 10 : 17;
    const fy = wrap(v * 6),
      dy = Math.min(fy, 1 - fy) / 6;
    for (let i = 0; i < size; i++) {
      const u = (i + 0.5) / size;
      const grit = tone(i, j, seed + 1),
        cloud = field(u, v, orb ? 46 : 14, 22, seed + 2);
      const streak = field(u, v, orb ? 273 : 69, 7, seed + 3),
        chip = field(u, v, 193, 137, seed + 4);
      const cellX = u * circumference + phase,
        fx = wrap(cellX),
        dx = Math.min(fx, 1 - fx) / circumference;
      const plate = tone(Math.floor(cellX) % circumference, cell, seed + 5);
      const seam = clamp(0.5 + (0.0015 - Math.min(2.8 * dx, dy)) * size);
      const rivet = clamp(0.5 + (0.004 - Math.hypot(2.8 * dx - 0.017, dy - 0.012)) * size);
      const belt = clamp(0.5 + (0.014 - Math.abs(v - 0.5)) * size);
      // Only the central diaphragm gets a pale double inspection hatch.
      const du = Math.abs(u - 0.5);
      const hatch = du < 0.031 && ((v > 0.189 && v < 0.449) || (v > 0.55 && v < 0.805));
      const outline =
        hatch &&
        (du > 0.028 ||
          du < 0.002 ||
          Math.min(...[0.189, 0.449, 0.55, 0.805].map((e) => Math.abs(v - e))) < 0.006);
      // The leg's source sleeve runs from v=.05 to v=.37, the shaft
      // below to v=.97. Keep the bands off the upper black bellows.
      const stripe = orb
        ? 0
        : clamp(
            0.5 +
              Math.max(
                0.033 - Math.abs(v - 0.505),
                0.008 - Math.abs(v - 0.825),
                0.004 - Math.abs(v - 0.849),
              ) *
                size,
          );
      const flex = !orb && v > 0.11 && v < 0.215;
      const cuff = !orb && (v < 0.074 || v > 0.891 || Math.abs(v - 0.388) < 0.014);
      const run = p.rain * Math.max(0, streak - 0.51) * (0.16 + 0.39 * cloud);
      const scratch =
        p.wear * clamp((0.69 * chip + 0.25 * grit + 0.42 * cloud + 0.21 * seam - 1.03) * 3.4);
      const lacquer = orb
        ? 1 +
          p.contrast * 0.27 * (plate - 0.46) -
          0.3 * seam -
          0.29 * rivet -
          0.47 * belt -
          (outline ? 0.39 : hatch ? 0.085 : 0)
        : flex
          ? 0.39 + 0.14 * Math.cos(v * Math.PI * 270)
          : cuff
            ? 0.72
            : 1;
      const stain = 1 + 0.1 * (grit - 0.5) + p.contrast * 0.28 * (cloud - 0.52) - run;
      let index = (j * size + i) * 4;
      for (let shift = 16; shift >= 0; shift -= 8) {
        const base = mix((pigment >>> shift) & 255, (p.band >>> shift) & 255, stripe);
        const rust = (0x745244 >>> shift) & 255;
        const value = mix(base * lacquer, mix(164, rust, cloud), scratch) * stain;
        rgba[index++] = Math.min(255, Math.max(0, Math.round(value)));
      }
      rgba[index] = 255;
    }
  }
  return { width: size, height: size, repeatV: true as const, rgba };
}
/** @param model - Checked geometry. @param p - Palette. @param quality -
 * Display resolution, independent of LOD. @param charts - Per-build bind UV.
 * @returns PBR inspection model; skinning carries the original paint along. */
export function decorate(
  model: GalleryModel,
  p: Controls,
  quality: GalleryTextureQuality,
  charts: ReadonlyMap<Float32Array, Float32Array>,
): GalleryModel {
  const size = { eco: 128, standard: 256, hd: 512, ultra: 1024 }[quality];
  return {
    ...model,
    facts: { ...model.facts, Skeleton: "55 source joints", Legs: 4, Motion: "New four-beat gait" },
    meshes: model.meshes.map((mesh) => {
      const orb = mesh.material.endsWith(".enamel");
      if (!orb && !mesh.material.endsWith(".tube")) return mesh;
      const uv = charts.get(mesh.positions);
      if (!uv) throw Error("Missing OG-9 bind UV");
      return { ...mesh, surfaceMap: { ...chart(p, size, orb), uv } };
    }),
  };
}
