import type { GalleryMesh } from "@scenurgy/asset-sdk";
import type { CosmosVec3 as V } from "../geometry";
import type { Body } from "./controls";
import { get, shell, turn, unit, type Sample } from "./mesh";

/** Bounded widths of the equirectangular primary chart. Higher widths are
 * for local inspection only; regular model and composition builds stay at 1024. */
export type PrimaryMapWidth = 512 | 1024 | 2048 | 4096;

/** Weather uses a smaller, power-of-two chart. Both kinds have twice as
 * many longitude samples as latitude samples. */
type MapWidth = 256 | PrimaryMapWidth;

/** 12-bit linear indexing has less than half an sRGB8 step of error even at the
 * steepest point in the sRGB toe. Reuse this private table over a whole map rather
 * than evaluating three fractional powers per texel on the worker's hot path. */
const encode = Uint8Array.from({ length: 4097 }, (_, i) => {
  const v = i / 4096;
  return Math.round(255 * (v <= 0.0031308 ? 12.92 * v : 1.055 * v ** (1 / 2.4) - 0.055));
});

/** @param sample - The same body-local field used by geometry and semantic picks.
 * @param alpha - Only weather supplies coverage. All solids have opaque texels.
 * @param width - Admitted source width in texels, not a renderer scale factor.
 * @returns A power-of-two, row-major equirectangular map. North is V=0; no vertical flip.
 * A texel spans one longitude interval. Sampling its centre leaves a half-interval
 * on both sides of the prime meridian for the renderer's repeating U filter. */
function paint(sample: (d: V) => Sample, alpha: boolean, width: MapWidth) {
  // Keep the same half-step convention and seam period at every tier.
  // Never allocate or filter another, smaller, source image first.
  const height = width / 2,
    rgba = new Uint8Array(width * height * 4);
  const cos = Float64Array.from({ length: width }, (_, j) => Math.cos((turn * (j + 0.5)) / width));
  const sin = Float64Array.from({ length: width }, (_, j) => Math.sin((turn * (j + 0.5)) / width));
  // A sampler reads its direction synchronously; only its current colour
  // and coverage are consumed here. Reuse the point on the 8M-texel path.
  const direction: [number, number, number] = [0, 0, 0];
  let i = 0;
  for (let row = 0; row < height; row++) {
    const polar = (Math.PI * (row + 0.5)) / height,
      r = Math.sin(polar);
    direction[1] = Math.cos(polar);
    for (let j = 0; j < width; j++) {
      direction[0] = r * get(cos, j);
      direction[2] = r * get(sin, j);
      const pixel = sample(direction),
        rgb = pixel.color;
      rgba[i++] = get(encode, Math.round(unit(rgb[0]) * 4096));
      rgba[i++] = get(encode, Math.round(unit(rgb[1]) * 4096));
      rgba[i++] = get(encode, Math.round(unit(rgb[2]) * 4096));
      rgba[i++] = alpha ? Math.round(255 * unit(pixel.alpha ?? 1)) : 255;
    }
  }
  return { width, height, rgba, ...(alpha ? { alpha: true } : {}) };
}

/** @param body - Static body axes and LOD. @param segments - Even number of longitude sectors.
 * @param style - One material finish. @param sample - Direction-space colour, displacement and labels.
 * @param options - Optional cloud coverage and admitted atlas width. Ordinary
 * bodies and weather default to 1024 and 512 texels, respectively.
 * @returns The regular welded shell at mid/far; a UV-charted copy at near. Lighting
 * normals come from the welded shell *before* the chart is split. Positions and normals
 * of chart copies are bit-identical; the seam and pole fan introduce no optical cracks.
 * The chart does not reorder faces: the original semantic ranges stay authoritative.
 */
export function mappedShell(
  body: Body,
  segments: number,
  style: Parameters<typeof shell>[2],
  sample: (d: V) => Sample,
  options: { readonly weather?: true; readonly width?: MapWidth } = {},
): GalleryMesh {
  const mesh = shell(body, segments, style, sample);
  if (body.lod !== "near") return mesh;
  const normalsIn = mesh.normals;
  if (!normalsIn) throw new Error("Missing welded shell normals");
  const source = normalsIn;
  const rows = segments / 2,
    last = mesh.positions.length / 3 - 1;
  // Each pole has one copy per fan wedge, with U at that wedge's midpoint.
  // All other rings have one duplicate at 2π so the seam spans 1/N, never 1−1/N.
  const south = segments + (segments + 1) * (rows - 1),
    size = south + segments;
  const positions = new Float32Array(3 * size),
    normals = new Float32Array(3 * size),
    uv = new Float32Array(2 * size);
  /** @param to - Chart index. @param from - Source index. @param u - Longitude. @param v - Colatitude. */
  function copy(to: number, from: number, u: number, v: number) {
    for (let axis = 0; axis < 3; axis++) {
      positions[3 * to + axis] = get(mesh.positions, 3 * from + axis);
      normals[3 * to + axis] = get(source, 3 * from + axis);
    }
    uv[2 * to] = u;
    uv[2 * to + 1] = v;
  }
  for (let j = 0; j < segments; j++) {
    const mid = (j + 0.5) / segments;
    copy(j, 0, mid, 0);
    copy(south + j, last, mid, 1);
  }
  for (let row = 0; row < rows - 1; row++)
    for (let j = 0; j <= segments; j++) {
      copy(
        segments + row * (segments + 1) + j,
        1 + row * segments + (j % segments),
        j / segments,
        (row + 1) / rows,
      );
    }
  // The original index buffer is private to this build. Patch it in place without
  // allocating another full index stream just for the seam copies.
  const indices = mesh.indices;
  for (let off = 0; off < indices.length; off += 3) {
    let first = segments - 1,
      final = false;
    for (let k = off; k < off + 3; k++) {
      const src = get(indices, k);
      if (src !== 0 && src !== last) {
        const j = (src - 1) % segments;
        first = Math.min(first, j);
        final ||= j === segments - 1;
      }
    }
    const wrap = final && first === 0,
      sector = wrap ? segments - 1 : first;
    for (let k = off; k < off + 3; k++) {
      const src = get(indices, k);
      if (src === 0 || src === last) indices[k] = (src === 0 ? 0 : south) + sector;
      else {
        const j = (src - 1) % segments;
        indices[k] =
          segments +
          Math.floor((src - 1) / segments) * (segments + 1) +
          (wrap && j === 0 ? segments : j);
      }
    }
  }
  // No second colour stream: multiplying the field twice darkens rock and squares
  // transparent cloud coverage. Gallery and software thumbnails both sample the map.
  return {
    ...style,
    positions,
    normals,
    indices,
    color: [1, 1, 1],
    ...(mesh.surfaces ? { surfaces: mesh.surfaces } : {}),
    surfaceMap: {
      ...paint(sample, options.weather === true, options.width ?? (options.weather ? 512 : 1024)),
      uv,
    },
  };
}
