import type { GalleryMesh } from "@scenurgy/asset-sdk";
import type { GeometryBatch } from "@scenurgy/asset-sdk";
import { unit, type Survey } from "./survey";

/** Intrinsic ceramic paint and unpainted retaining stock, sRGB. The small
 * emitter has a fixed pigment; power does not affect any other finish.
 * Tuple format: packed albedo, roughness, metalness. */
const stock = {
  invert: [0x384150, 0.68, 0.14],
  route: [0x837875, 0.49, 0.27],
  concrete: [0x877e79, 0.78, 0.05],
  skin: [0xc5b7a4, 0.58, 0.24],
  pearl: [0xb9bec2, 0.46, 0.23],
  grey: [0x989a9d, 0.48, 0.38],
  girders: [0x515a64, 0.5, 0.54],
  bronze: [0xad8972, 0.38, 0.72],
  silver: [0xe1d5bc, 0.33, 0.57],
  line: [0xf2c397, 0.28, 0.03],
  beacon: [0x99ceff, 0.24, 0.06],
} as const;
export type Finish = keyof typeof stock;

/** Variable-length workshops cut from coiled stock. The two resolutions
 * are sampled in one 512-unit design frame: a mid-level sheet loses fine
 * lines without replacing its major pattern. Contrasting gaskets, vents
 * and paint codes are all intrinsic pigment. No incident-light quantities
 * enter the recipe.
 * @param seed - Survey key. @param side - Power of two, 256 or 512. */
function sheet(seed: number, side: number): Uint8Array {
  const rgba = new Uint8Array(side * side * 4);
  const pitch = 512 / side;
  // Unequal courses avoid a regular square textile over a whole province.
  const rows = [32, 68, 48, 90, 46, 58, 74, 96];
  let y0 = 0;
  for (const [r, h] of rows.entries()) {
    const shift = Math.floor(unit(seed, r) * 511);
    let x0 = 0;
    for (let col = 0; x0 < 512; col++) {
      const key = r * 500 + col * 13;
      const w = Math.min(512 - x0, 16 + 2 * Math.floor(42 * unit(seed, key)));
      const base = 179 + Math.floor(unit(seed, key + 1) * 72);
      const duct = unit(seed, key + 2);
      const bay = 6 + Math.floor(unit(seed, key + 3) * 8);
      const split = Math.floor((0.2 + unit(seed, key + 4) * 0.6) * w);
      const mark = unit(seed, key + 5);
      for (let y = 0; y < h; y += pitch)
        for (let x = 0; x < w; x += pitch) {
          const u = x / w,
            v = y / h;
          const radius = Math.hypot(x - w * 0.5, y - h * 0.5);
          const rim = Math.min(w, h) * 0.29;
          // Alternate long ribs, heat exchangers, concentric inspection covers
          // and undecorated overlapping plates. All share one wrapping texture.
          let value = base;
          if (duct < 0.27 && u > 0.1 && u < 0.78 && v > 0.14 && v < 0.85) {
            value = y % 6 < 3 ? 96 : 169;
            if (x % 24 < 2) value = 203;
          } else if (duct > 0.94 && radius < rim + 3) {
            if (Math.abs(radius - rim) < 2 || radius < rim * 0.4) value = 126;
            else value = 215;
          } else if (duct < 0.62) {
            if (x < split) value = base - 24;
            if (Math.abs(x - split) < 1.5 || (x % bay < 1 && x > split)) value = 111;
            if (x > split && v > 0.68) value = 174;
          } else if (duct < 0.94 && v > 0.15 && v < 0.28 && u > 0.11) {
            value = x % 12 < 8 ? 131 : 201;
          }
          if (x === 0 || y === 0) value = 105;
          // Longer maintenance markings run along a course, not around every
          // tile. Their direction is structural and independent of the camera.
          if (h > 70 && y > h - 11 && y < h - 4) value = y % 4 < 2 ? 104 : 152;
          const copper = mark > 0.72 && u > 0.21 && u < 0.82 && v > 0.13 && v < 0.18;
          const j = (((y0 + y) / pitch) * side + Math.floor(((x + x0 + shift) % 512) / pitch)) * 4;
          rgba[j] = copper ? 222 : value;
          rgba[j + 1] = copper ? 164 : value;
          rgba[j + 2] = copper ? 116 : value;
          rgba[j + 3] = 255;
        }
      x0 += w;
    }
    y0 += h;
  }
  return rgba;
}
/** @param plan - Independent scale and power controls.
 * @param batches - Exact surface ownership from the pack's Facets writer.
 * @returns One draw per alloy, centimetre-stable planar UV in local metres.
 * Adjacent roofs share the same chart; west/east and north/south walls use
 * the longer projection to avoid pulling pigment up retaining walls. */
export function finishTerrain(plan: Survey, batches: readonly GeometryBatch[]): GalleryMesh[] {
  const side = plan.lod === 0 ? 512 : 256;
  const rgba = plan.lod === 2 ? undefined : sheet(plan.seed, side);
  return batches.map((batch) => {
    const { positions: p, normals: n, indices, surfaces } = batch;
    const key = batch.id.slice("city.land.".length) as Finish;
    const [rgb, roughness, metallic] = stock[key];
    const mesh: GalleryMesh = {
      part: "city.land",
      material: "city.land." + key,
      positions: p,
      normals: n,
      indices,
      roughness,
      metallic,
      color: [(rgb >> 16) / 255, ((rgb >> 8) & 255) / 255, (rgb & 255) / 255],
      surfaces: surfaces.map((r) => ({ ...r, part: r.slot.slice(0, -key.length - 1) })),
      ...(key === "line" || key === "beacon" ? { emission: plan.power * 4 } : {}),
    };
    if (!rgba || key === "line" || key === "beacon" || key === "silver" || key === "bronze")
      return mesh;
    const uv = new Float32Array((p.length / 3) * 2);
    for (let i = 0, j = 0; i < p.length; i += 3, j += 2) {
      const roof = Math.abs(n[i + 1] ?? 0) > 0.72;
      const side = !roof && Math.abs(n[i] ?? 0) > Math.abs(n[i + 2] ?? 0);
      uv[j] = (p[i + (side ? 2 : 0)] ?? 0) / plan.panelPitch;
      uv[j + 1] = (p[i + (roof ? 2 : 1)] ?? 0) / plan.panelPitch;
    }
    return {
      ...mesh,
      surfaceMap: { width: side, height: side, rgba, uv, repeatV: true, grain: 0.2 },
    };
  });
}
