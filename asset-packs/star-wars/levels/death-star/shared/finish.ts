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
  // The shared four-metre repeat contains four two-metre service panels.
  // Constant *physical* pitch preserves the pattern when changing LOD.
  const panel = size / 2;
  for (let y = 0; y < size; y++) {
    const v = y % panel,
      row = Math.floor(y / panel);
    for (let x = 0; x < size; x++) {
      const column = Math.floor(x / panel);
      const u = x % panel;
      const h = (Math.imul(x + 71, 0x1976f08d) ^ Math.imul(y + 3, 0x4d01717b)) >>> 0;
      const finish = (column * 13 + row * 19 + column * row * 7) % 9;
      // These are paint boundaries, stamped metal marks and small
      // pigment differences, not highlights or ambient occlusion.
      // Half-texel symmetry keeps the outer joint continuous across tiles.
      const a = Math.min(u + 0.5, panel - u - 0.5) / panel;
      const b = Math.min(v + 0.5, panel - v - 0.5) / panel;
      const gap = Math.min(a, b) < 0.004;
      const screw = (a - 0.041) ** 2 + (b - 0.041) ** 2 < 0.000078;
      const stamp = a < 0.14 && a > 0.075 && Math.abs(b - 0.04) < 0.004;
      const grain = (h >>> 29) + ((y * 17) % 5);
      const k = gap ? 166 : screw ? 133 : stamp ? 202 : 229 + finish + grain;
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
 * Instead the sampler tiles one job-owned image, at 128 px/m near and
 * 64 px/m at the middle tier, even on a 156 m through-gallery. */
export function stationFinish(lod: 0 | 1 | 2): StationFinish {
  if (lod === 2) return () => ({});
  const size = lod === 0 ? 512 : 256;
  let rgba: Uint8Array | undefined;
  return ({ positions: p, normals: n }) => {
    if (p.length % 3 !== 0 || (n && n.length !== p.length))
      throw RangeError("Malformed station finish stream");
    const unit = 1 / 4;
    const uv = new Float32Array((p.length / 3) * 2);
    for (let i = 0, j = 0; i < p.length; i += 3, j += 2) {
      const x = Math.abs(n?.[i] ?? 0),
        y = Math.abs(n?.[i + 1] ?? 1),
        z = Math.abs(n?.[i + 2] ?? 0);
      uv[j] = 0.5 + unit * (p[i + (x > y && x >= z ? 2 : 0)] ?? 0);
      uv[j + 1] = 0.5 + unit * (p[i + (y >= x && y >= z ? 2 : 1)] ?? 0);
    }
    return {
      surfaceMap: {
        repeatV: true,
        grain: 0.38,
        width: size,
        height: size,
        rgba: (rgba ??= laminate(size)),
        uv,
      },
    };
  };
}
