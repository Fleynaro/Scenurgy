import type { GalleryMesh, GalleryTextureQuality } from "@scenurgy/asset-sdk";
import type { AatControls } from "./parameters";

/** @param i - Lattice column. @param j - Row. @param seed - Independent
 * pigment salt. @returns Unit noise, invariant to tessellation and traversal. */
function speck(i: number, j: number, seed: number) {
  let u = Math.imul(i, 0x935a71d9) ^ Math.imul(j, 0x3c67e89b) ^ Math.imul(seed, 0xb5297a4d);
  u = Math.imul(u ^ (u >>> 15), 0x7feb352d);
  u = Math.imul(u ^ (u >>> 17), 0x846ca68b);
  return ((u ^ (u >>> 16)) >>> 0) / 4294967296;
}
const unit = (a: number) => Math.min(1, Math.max(0, a));
/** @param p - Palette/wear amplitudes. @param quality - Material resolution,
 * independent of triangle budget. @returns One tiled swatch for all enamel
 * draws. An offset every second row prevents a visible square grid; metal
 * shows through most often near joints. No light or cast shadows in albedo. */
function enamel(p: AatControls, quality: GalleryTextureQuality) {
  const size = { eco: 128, standard: 256, hd: 512, ultra: 1024 }[quality];
  const rgba = new Uint8Array(size * size * 4);
  for (let j = 0; j < size; j++) {
    const v = (j + 0.5) / size,
      row = Math.floor(v * 4),
      dy = v * 4 - row;
    const stagger = speck(1, row, p.seed),
      n = row % 2 === 0 ? 3 : 4;
    for (let i = 0; i < size; i++) {
      const u = ((i + 0.5) / size + stagger) % 1,
        col = Math.floor(u * n),
        dx = u * n - col;
      const border = Math.min(Math.min(dx, 1 - dx) / n, Math.min(dy, 1 - dy) / 4);
      const line = unit(0.5 + (0.00135 - border) * size);
      const edge = unit(1 - 73 * border);
      const grain = speck(i, j, p.seed + 1),
        stain = speck(Math.floor(u * 237), row, p.seed + 2);
      const chip = unit((grain + 0.6 * edge + 0.3 * stain - 1.32) * 4);
      const stripe = unit((stain - 0.76) * 4) * unit(1 - 1.6 * dy);
      const pigment = 0.978 - 0.19 * line + p.variation * (speck(col, row, p.seed) - 0.5) * 0.14;
      const oxide = p.dirt * 0.12 * stripe;
      const dye = pigment - p.wear * (chip * 0.32 + 0.075 * (grain - 0.5));
      const at = 4 * (i + j * size);
      rgba[at] = Math.round(255 * unit(dye - oxide * 0.72));
      rgba[at + 1] = Math.round(255 * unit(dye - oxide));
      rgba[at + 2] = Math.round(255 * unit(dye - oxide * 1.18));
      rgba[at + 3] = 255;
    }
  }
  return { rgba, width: size, height: size, repeatV: true as const };
}
/** @param mesh - Facets writer: each part owns its vertices.
 * @param p - Anisotropic design scale and nominal atlas pitch.
 * @returns New procedural coordinates per contiguous semantic part. Keep
 * adjacent triangles on the same chart, rather than switching projection
 * every time an interpolated curved panel tips past a 45-degree boundary.
 * The crown and skirt use a single plan chart; tall pods and body shells
 * unfold around a low fore/aft axis with a flat limit at the underside.
 * A stretched vehicle keeps the same features in the same positions.
 */
function chart(mesh: GalleryMesh, p: AatControls) {
  const { positions: v, indices } = mesh,
    uv = new Float32Array((2 * v.length) / 3);
  const sx = p.scale * p.width,
    sy = p.scale * p.height,
    sz = p.scale * p.length;
  for (const run of mesh.surfaces ?? []) {
    const path = run.part;
    const crown = /^aat\.(skirt|roof)(\.|$)/.test(path);
    const interior = path.startsWith("aat.cabin.");
    for (let i = run.firstIndex; i < run.firstIndex + run.indexCount; i++) {
      const vertex = indices[i] ?? NaN;
      const x = (v[3 * vertex] ?? NaN) / sx,
        y = (v[3 * vertex + 1] ?? NaN) / sy,
        z = (v[3 * vertex + 2] ?? NaN) / sz;
      // y0 is below the curved sides. atan2 is continuous across the
      // shoulder and centre, independent of vertex ordering or normals.
      const u = crown || interior ? x : 1.08 * Math.atan2(x, Math.max(y - 0.12, 0.018));
      uv[2 * vertex] = u / p.pitch;
      uv[2 * vertex + 1] = -(interior ? y + z : z) / p.pitch;
    }
  }
  return uv;
}
/** @param p - Absolute geometry scale and editable pigment. @param quality -
 * User material tier. @returns A pure per-draw decorator. No source
 * bitmap, UV island, AO, animation or embedded material is consulted. */
export function finishing(p: AatControls, quality: GalleryTextureQuality) {
  const paint = enamel(p, quality);
  return (m: GalleryMesh): GalleryMesh => {
    if (/\.(shell|trim|faded|detail|inset)$/.test(m.material))
      return {
        ...m,
        metallic: 0.24,
        roughness: 0.72 - 0.42 * p.gloss,
        weathering: 0.38 * p.wear,
        surfaceMap: { ...paint, uv: chart(m, p) },
      };
    if (/\.(strut|gloss)$/.test(m.material))
      return {
        ...m,
        stock: "metal",
        stockStrength: 0.55,
        metallic: 0.38,
        weathering: p.wear * 0.35,
      };
    if (/\.(joint|dark)$/.test(m.material))
      return { ...m, stock: "rubber", stockStrength: 0.31, metallic: 0, weathering: 0.17 * p.wear };
    return m;
  };
}
