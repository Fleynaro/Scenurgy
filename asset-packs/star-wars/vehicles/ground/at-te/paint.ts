import type { GalleryTextureQuality, GalleryModel } from "@scenurgy/asset-sdk";
import type { GalleryFinish } from "@scenurgy/asset-sdk/gallery-provider";
import type { Controls } from "./parameters";

export const paints = ["armor", "shield", "frame", "joint", "glass", "marker"] as const;
export type Paint = (typeof paints)[number];
const wrap = (x: number) => x - Math.floor(x);
const clamp = (x: number) => Math.max(0, Math.min(1, x));

/** @param x - Stable feature index. @param y - Coordinate or component.
 * @param seed - Paint seed. @returns Reproducible hash in [0,1). */
export function tone(x: number, y: number, seed: number) {
  let n = Math.imul(x, 0x9e3779b1) ^ Math.imul(y, 0x85ebca6b) ^ Math.imul(seed + 1, 0xc2b2ae35);
  n = Math.imul(n ^ (n >>> 16), 0x7feb352d);
  n = Math.imul(n ^ (n >>> 15), 0x846ca68b);
  return ((n ^ (n >>> 16)) >>> 0) / 4294967296;
}

/** @param p - RGB and finish controls. @param paint - Semantic material.
 * @returns PBR values. The plated materials have an absolute colour chart;
 * leave the uniform white so the renderer does not tint them twice. */
export function swatch(p: Controls, paint: Paint): GalleryFinish {
  if (paint === "marker") return { rgb: p.marker, roughness: 0.23, emission: p.glow };
  if (paint === "glass") return { rgb: p.glass, roughness: 0.17, clearFinish: 0.8 };
  if (paint === "joint") return { rgb: p.joint, roughness: 0.75, metallic: 0.25 };
  if (paint === "frame") return { rgb: p.frame, roughness: 0.62 - 0.21 * p.gloss, metallic: 0.62 };
  return {
    rgb: 0xffffff,
    roughness: 0.7 + 0.11 * p.jointWear - 0.38 * p.gloss,
    metallic: 0.19,
    clearFinish: 0.31 * p.gloss,
  };
}

/** @param p - Surface assignments in the undeformed frame.
 * @param size - Power of two for stable mipmaps.
 * @param shield - Smaller leg shields use a different marking pitch.
 * @returns A seamless local sRGB paint chart. This is pigment only:
 * no imported imagery, baked diffuse illumination, shadows or normals. */
function chart(p: Controls, size: number, shield: boolean) {
  const rgba = new Uint8Array(size * size * 4),
    seed = p.seed + (shield ? 53 : 0);
  const rows = Math.round((shield ? 6 : 10) / p.pitch),
    columns = Math.round((shield ? 4 : 7) / p.pitch);
  // Normalized half-widths allocate up to 42% of a hull motif and 66%
  // of a smaller leg motif, leaving a paint border even at maximum width.
  const width = p.bandWidth * (shield ? 0.33 : 0.21);
  const count = p.repeat;
  for (let y = 0; y < size; y++) {
    const v = (y + 0.5) / size,
      j = Math.floor(v * rows),
      fy = wrap(v * rows);
    const edgeY = Math.min(fy, 1 - fy) / rows;
    const phase = (tone(0, j, seed) - 0.5) * 0.46;
    for (let x = 0; x < size; x++) {
      const u = (x + 0.5) / size;
      const section = columns * u + phase;
      const i = (Math.floor(section) + columns) % columns,
        fx = wrap(section);
      const edgeX = Math.min(fx, 1 - fx) / columns;
      const edge = Math.min(edgeX, edgeY);
      // At the 8 m body repeat, .0016 is a 13 mm seam half-width.
      // At HD the one-texel linear fringe softens aliasing as panels turn.
      // Corner caps are centred 64 mm from each edge (half that on legs).
      const seam = clamp(0.5 + (0.0016 - edge) * size);
      const rivet = clamp(0.5 + (0.0027 - Math.hypot(edgeX - 0.008, edgeY - 0.008)) * size);
      // Chip noise lives at paint resolution, broad stains occupy ~10 cm
      // patches, and 289 narrow runnels terminate at the next plate row.
      const chip = tone(x, y, seed + 9),
        cloud = tone(Math.floor(u * 81), Math.floor(v * 97), seed + 11);
      const runoff = Math.max(0, tone(Math.floor(u * 289), j, seed + 8) - 0.63) * fy * fy;
      const patina =
        p.jointWear * clamp((chip + cloud * 0.31 + clamp(1 - edge * 96) * 0.64 - 1.1) * 2.2);
      const panel = tone(i, j, seed + 4);
      const dye =
        1 +
        p.contrast * (0.23 * (panel - 0.59) + 0.075 * (cloud - 0.51)) +
        0.055 * (chip - 0.5) -
        0.46 * seam -
        0.29 * rivet -
        0.45 * runoff * p.rain;
      // Narrow witness line beside a wide field, with clean breaks at panel seams.
      const d = Math.abs(wrap((u - 0.5 - p.offset) * count + 0.5) - 0.5);
      const band =
        width === 0
          ? 0
          : clamp(0.5 + ((width - d) * size) / count) +
            clamp(0.5 + ((0.009 - Math.abs(d - width - 0.025)) * size) / count);
      const ink = clamp(band) * (1 - patina) * (shield ? p.accent : 1);
      let q = (y * size + x) * 4;
      for (let shift = 16; shift >= 0; shift -= 8) {
        const c = (p.armor >>> shift) & 255,
          s = (p.stripe >>> shift) & 255;
        const base = c + (s - c) * ink;
        rgba[q++] = Math.max(0, Math.min(255, Math.round(dye * (base + (139 - base) * patina))));
      }
      rgba[q] = 255;
    }
  }
  return { width: size, height: size, rgba, repeatV: true as const };
}

/** @param model - Gallery projection with original bidirectional bindings.
 * @param p - Seed and surface controls. @param quality - Independent tier.
 * @param charts - Same-build flat projections from the SDK writer.
 * @returns Weathered hull and articulated plates; the maps move with them. */
export function decorate(
  model: GalleryModel,
  p: Controls,
  quality: GalleryTextureQuality,
  charts: ReadonlyMap<Float32Array, Float32Array>,
): GalleryModel {
  const size = { eco: 128, standard: 256, hd: 512, ultra: 1024 }[quality];
  return {
    ...model,
    meshes: model.meshes.map((mesh) => {
      const shield = mesh.material.endsWith(".shield");
      if (!shield && !mesh.material.endsWith(".armor")) return mesh;
      const uv = charts.get(mesh.positions);
      if (!uv) throw Error("Missing AT-TE panel chart");
      return { ...mesh, surfaceMap: { ...chart(p, size, shield), uv } };
    }),
  };
}
