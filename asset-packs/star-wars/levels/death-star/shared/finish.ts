import type { GallerySurfaceMap } from "@scenurgy/asset-sdk";

/** Share pixels per generation job. A global atlas would be detached on the
 * first worker transfer. UV coordinates, unlike the pixels, belong to a draw. */
export type StationFinish = (batch: {
  readonly positions: Float32Array;
  readonly normals?: Float32Array | undefined;
}) => { readonly surfaceMap?: GallerySurfaceMap };

/** One neutral sheet for all metal plating. The caller supplies the actual PBR
 * pigment, roughness and metallic factors. Recess coating, occasional stamped
 * corners and a faint directional grain keep the colour modulation subtle. These are intrinsic pigment
 * variations, never baked ambient occlusion or lighting;
 * they do not create a false physical seam or a separate draw for each rivet. */
function laminate(size: number) {
  const pixels = new Uint8Array(4 * size * size);
  const panel = size / 16;
  for (let y = 0; y < size; y++) {
    const v = y % panel,
      row = Math.floor(y / panel);
    for (let x = 0; x < size; x++) {
      const column = Math.floor(x / panel);
      const u = x % panel;
      const h = (Math.imul(x + 71, 0x1976f08d) ^ Math.imul(y + 3, 0x4d01717b)) >>> 0;
      const finish = (column * 13 + row * 19 + column * row * 7) % 9;
      // Keep glints narrow: at grazing angles they should resolve via mipmaps,
      // not into a field of unrelated yellow dots.
      const gap = u === 0 || v === 0;
      const recess = u === 1 || v === 1;
      const screw = (u === 3 || u === panel - 3) && (v === 3 || v === panel - 3);
      const k = gap ? 198 : screw ? 175 : recess ? 251 : 233 + finish + (h >>> 29) + ((y * 17) % 5);
      const i = (y * size + x) * 4;
      pixels[i] = k;
      pixels[i + 1] = k + 1;
      pixels[i + 2] = k + 2;
      pixels[i + 3] = 255;
    }
  }
  return pixels;
}

/** Triplanar face projection for hard-surface batches. Use the dominant normal
 * to select an undistorted XY, XZ or ZY chart. Don't take the fractional part
 * at the corners: doing so collapses the UVs of an entire multi-panel wall.
 * 64 m covers the usual modules; longer pieces get a larger enclosing sheet. */
export function stationFinish(lod: 0 | 1 | 2): StationFinish {
  if (lod === 2) return () => ({});
  const size = lod === 0 ? 512 : 256;
  let rgba: Uint8Array | undefined;
  return ({ positions: p, normals: n }) => {
    if (p.length % 3 !== 0 || (n && n.length !== p.length))
      throw RangeError("Malformed station finish stream");
    let radius = 32;
    for (let i = 0; i < p.length; i++) radius = Math.max(radius, Math.abs(p[i] ?? NaN));
    if (!Number.isFinite(radius)) throw RangeError("Invalid station texture extent");
    const unit = 0.5 / (16 * Math.ceil(radius / 16));
    const uv = new Float32Array((p.length / 3) * 2);
    for (let i = 0, j = 0; i < p.length; i += 3, j += 2) {
      const x = Math.abs(n?.[i] ?? 0),
        y = Math.abs(n?.[i + 1] ?? 1),
        z = Math.abs(n?.[i + 2] ?? 0);
      uv[j] = 0.5 + unit * (p[i + (x > y && x >= z ? 2 : 0)] ?? 0);
      uv[j + 1] = 0.5 + unit * (p[i + (y >= x && y >= z ? 2 : 1)] ?? 0);
    }
    return { surfaceMap: { width: size, height: size, rgba: (rgba ??= laminate(size)), uv } };
  };
}
