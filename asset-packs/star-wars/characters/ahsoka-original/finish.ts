import type { GallerySurfaceMap } from "@scenurgy/asset-sdk";
import { pigment, type Point } from "./pigments";
export { finishFor, finishColor, finishProperties, vertexColor } from "./pigments";
/** Independent triangle chart. @param name Original semantic region. @param first
 * Welded island identifier. @param points Triangular rest-position soup in source
 * units. @param normals Unused for pigment (no baked illumination). @param indices
 * Sequential soup indices. Pixel-center UV corners leave a duplicated gutter on all
 * sides. Positions beyond the hypotenuse clamp to that edge to avoid dark mips.
 * No GLB texture coordinates, images, tangent information or RGB reach this function. */
export function buildSurfaceMap(
  name: string,
  first: number,
  points: readonly Point[],
  _normals: readonly Point[],
  indices: readonly number[],
): GallerySurfaceMap | undefined {
  const count = points.length / 3;
  if (!count) return undefined;
  if (
    !Number.isInteger(count) ||
    indices.length !== points.length ||
    indices.some((v, i) => v !== i)
  )
    throw Error("Ahsoka chart requires a sequential triangle soup");
  // Closest views need fine facial linework, unlike e.g. the tights. Keep power-of-two
  // dimensions and a bounded tile per triangle instead of allocating full HD per draw.
  if ((name === "head" && first === 0) || (name === "head_mouth_eyes" && first >= 57))
    return portrait(name, first, points);
  const tile =
    name === "head" || name === "torso"
      ? 64
      : name === "head_mouth_eyes" || name.endsWith("_arm") || name.endsWith("_leg")
        ? 32
        : name === "hips"
          ? 8
          : 16;
  const cols = 2 ** Math.ceil(Math.log2(Math.sqrt(count))),
    rows = 2 ** Math.max(0, Math.ceil(Math.log2(count / cols)));
  const width = cols * tile,
    height = rows * tile,
    rgba = new Uint8Array(width * height * 4),
    uv = new Float32Array(points.length * 2);
  const margin = 1.5,
    edge = tile - 2 * margin - 1;
  for (let t = 0; t < count; t++) {
    const ox = (t % cols) * tile,
      oy = Math.floor(t / cols) * tile,
      i = t * 3,
      a = points[i]!,
      b = points[i + 1]!,
      c = points[i + 2]!;
    uv.set(
      [
        (ox + margin + 0.5) / width,
        (oy + margin + 0.5) / height,
        (ox + margin + edge + 0.5) / width,
        (oy + margin + 0.5) / height,
        (ox + margin + 0.5) / width,
        (oy + margin + edge + 0.5) / height,
      ],
      i * 2,
    );
    for (let sy = 0; sy < tile; sy++)
      for (let sx = 0; sx < tile; sx++) {
        let bx = Math.max(0, (sx - margin) / edge),
          cy = Math.max(0, (sy - margin) / edge);
        const sum = bx + cy;
        if (sum > 1) {
          bx /= sum;
          cy /= sum;
        }
        const q = 1 - bx - cy,
          rgb = pigment(
            name,
            first,
            q * a[0] + bx * b[0] + cy * c[0],
            q * a[1] + bx * b[1] + cy * c[1],
            q * a[2] + bx * b[2] + cy * c[2],
          ),
          j = 4 * ((oy + sy) * width + ox + sx);
        rgba[j] = Math.round(rgb[0]);
        rgba[j + 1] = Math.round(rgb[1]);
        rgba[j + 2] = Math.round(rgb[2]);
        rgba[j + 3] = 255;
      }
  }
  return { width, height, rgba, uv };
}

/** A continuous planar face chart, independent of source seams. Every artist-space
 * landmark receives uniform texel density, unlike a per-triangle atlas of a low poly
 * eyelid, which blurs small curves across a large triangle. A separate back lane
 * prevents the front paint leaking onto the neck. Two points of an eye may occupy
 * the same XY when projected: the eyes have their own narrow, front-only chart.
 * @param name Source surface. @param first Welded island ID. @param points Triangle
 * soup already split at the original hard normals/semantic boundaries. */
function portrait(name: string, first: number, points: readonly Point[]): GallerySurfaceMap {
  const eye = name !== "head",
    side = first === 63 ? -1 : 1;
  const lowX = eye ? (side < 0 ? -0.205 : 0.044) : -0.279,
    highX = eye ? (side < 0 ? -0.05 : 0.199) : 0.273;
  const lowY = eye ? 6.222 : 5.659,
    highY = eye ? 6.303 : 6.58;
  const width = eye ? 256 : 1024,
    height = eye ? 128 : 1024,
    half = eye ? width : width / 2;
  const rgba = new Uint8Array(width * height * 4),
    uv = new Float32Array(points.length * 2);
  for (let y = 0; y < height; y++)
    for (let x = 0; x < width; x++) {
      const back = !eye && x >= half,
        px = lowX + (((x % half) + 0.5) / half) * (highX - lowX),
        py = lowY + ((y + 0.5) / height) * (highY - lowY);
      const c = pigment(name, first, px, py, back ? -0.2 : 0.3),
        j = 4 * (y * width + x);
      rgba[j] = Math.round(c[0]);
      rgba[j + 1] = Math.round(c[1]);
      rgba[j + 2] = Math.round(c[2]);
      rgba[j + 3] = 255;
    }
  for (let i = 0; i < points.length; i += 3) {
    const front = eye || (points[i]![2] + points[i + 1]![2] + points[i + 2]![2]) / 3 > 0.08;
    for (let k = i; k < i + 3; k++) {
      const p = points[k]!,
        a = (p[0] - lowX) / (highX - lowX),
        b = (p[1] - lowY) / (highY - lowY);
      uv[2 * k] = ((front ? 0 : half) + Math.max(0.5, Math.min(half - 0.5, a * half))) / width;
      uv[2 * k + 1] = Math.max(0.5 / height, Math.min(1 - 0.5 / height, b));
    }
  }
  return { width, height, rgba, uv };
}
