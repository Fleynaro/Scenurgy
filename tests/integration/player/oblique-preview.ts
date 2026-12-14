import type { Cell, SiteGeometry } from "@scenurgy/settlement-pack";

interface Camera {
  /** Focus in the recovered Site metre frame. */
  readonly target: readonly [number, number, number];
  readonly widthM: number;
  /** Degrees from +Z towards +X, looking down by elevation degrees. */
  readonly azimuth: number;
  readonly elevation: number;
  readonly lightAzimuth?: number;
  readonly lightElevation?: number;
  readonly width?: number;
  readonly height?: number;
}

type Page = { readonly mesh: SiteGeometry; readonly offset?: Cell };
type Vertex = readonly [
  number,
  number,
  number,
  number,
  number,
  number,
  number,
  number,
  number,
  number,
];
const rad = Math.PI / 180;

// Same parallel projection as the signed street plan, with a freely
// oriented camera. Both depth passes use the original metre scale.
function frame(azimuth: number, elevation: number, w: number, h: number, span: number) {
  const c = Math.cos(azimuth * rad),
    s = Math.sin(azimuth * rad);
  const r = Math.cos(elevation * rad),
    t = Math.sin(elevation * rad),
    scale = w / span;
  return {
    w,
    h,
    scale,
    z: new Float32Array(w * h).fill(-Infinity),
    right: (x: number, z: number) => (x * c - z * s) * scale + (w - 1) * 0.5,
    down: (x: number, y: number, z: number) =>
      ((x * s + z * c) * t - y * r) * scale + (h - 1) * 0.5,
    front: (x: number, y: number, z: number) => (x * s + z * c) * r + y * t,
  };
}
type Plane = ReturnType<typeof frame>;

// A bounded sun projection of these same opaque triangles supplies
// contact shadows. Never add proxy crowns, synthetic ground or outlines.
function lightAt(sun: Plane, x: number, y: number, z: number) {
  const i = Math.round(x),
    j = Math.round(y);
  if (i < 1 || i >= sun.w - 1 || j < 1 || j >= sun.h - 1) return 1;
  let n = 0;
  for (let row = j - 1; row <= j + 1; row++)
    for (let k = row * sun.w + i - 1; k <= row * sun.w + i + 1; k++)
      if (Number(sun.z[k]) <= z + 1.65 / sun.scale) n++;
  return n / 9;
}

// Positions in the light and camera projections are affine in the
// original triangle; interpolate them with exactly the colour weights.
function face(f: Plane, sun: Plane, a: Vertex, b: Vertex, c: Vertex, image?: Float32Array) {
  const dx = b[0] - a[0],
    dy = b[1] - a[1],
    ex = c[0] - a[0],
    ey = c[1] - a[1],
    det = dx * ey - dy * ex;
  if (Math.abs(det) < 1e-10) return;
  const x0 = Math.max(0, Math.ceil(Math.min(a[0], b[0], c[0]))),
    x1 = Math.min(f.w - 1, Math.floor(Math.max(a[0], b[0], c[0]))),
    y0 = Math.max(0, Math.ceil(Math.min(a[1], b[1], c[1]))),
    y1 = Math.min(f.h - 1, Math.floor(Math.max(a[1], b[1], c[1])));
  for (let y = y0; y <= y1; y++)
    for (let x = x0; x <= x1; x++) {
      const u = ((x - a[0]) * ey - (y - a[1]) * ex) / det,
        v = ((y - a[1]) * dx - (x - a[0]) * dy) / det,
        w = 1 - u - v;
      if (Math.min(u, v, w) < -1e-8) continue;
      const k = y * f.w + x,
        d = w * a[2] + u * b[2] + v * c[2];
      if (d <= Number(f.z[k])) continue;
      f.z[k] = d;
      if (!image) continue;
      const sx = w * a[3] + u * b[3] + v * c[3],
        sy = w * a[4] + u * b[4] + v * c[4],
        sd = w * a[5] + u * b[5] + v * c[5];
      const lit = lightAt(sun, sx, sy, sd) * (w * a[6] + u * b[6] + v * c[6]);
      // Soft skylight remains in shade. Use the submitted linear RGB;
      // this is a CPU lighting study, not the Player's PBR output.
      image[3 * k] = (w * a[7] + u * b[7] + v * c[7]) * (0.36 + 1.07 * lit);
      image[3 * k + 1] = (w * a[8] + u * b[8] + v * c[8]) * (0.42 + 1.01 * lit);
      image[3 * k + 2] = (w * a[9] + u * b[9] + v * c[9]) * (0.53 + 0.89 * lit);
    }
}

function pass(pages: readonly Page[], view: Camera, f: Plane, sun: Plane, image?: Float32Array) {
  let faces = 0;
  const [tx, ty, tz] = view.target;
  for (const { mesh, offset = [0, 0] } of pages)
    for (const b of mesh.batches) {
      const vert = (i: number): Vertex => {
        const a = Number(b.indices[i]),
          k = 3 * a;
        const x = Number(b.positions[k]) + offset[0] - tx,
          y = Number(b.positions[k + 1]) - ty,
          z = Number(b.positions[k + 2]) + offset[1] - tz;
        const light = sun.front(
          Number(b.normals[k]),
          Number(b.normals[k + 1]),
          Number(b.normals[k + 2]),
        );
        return [
          f.right(x, z),
          f.down(x, y, z),
          f.front(x, y, z),
          sun.right(x, z),
          sun.down(x, y, z),
          sun.front(x, y, z),
          Math.max(0, light),
          Number(b.colors[4 * a]),
          Number(b.colors[4 * a + 1]),
          Number(b.colors[4 * a + 2]),
        ];
      };
      for (let i = 0; i < b.indices.length; i += 3)
        face(f, sun, vert(i), vert(i + 1), vert(i + 2), image);
      faces += b.indices.length / 3;
    }
  return faces;
}

function encoded(v: number) {
  return Math.round(255 * Math.min(1, v <= 0.0031308 ? 12.92 * v : 1.055 * v ** (1 / 2.4) - 0.055));
}

/** @param pages - Original measured, indexed triangles in the same local frame.
 * @param view - Framing only. No edit to any position, colour or winding.
 * @returns An antialiased CPU review image. Empty samples are counted
 * independently; a caller can insist that a landscape fills the crop. */
export function obliquePreview(pages: readonly Page[], view: Camera) {
  const width = view.width ?? 960,
    height = view.height ?? 600;
  if (
    !Number.isInteger(width) ||
    !Number.isInteger(height) ||
    Math.min(width, height) < 1 ||
    Math.max(width, height) > 1536 ||
    !(view.widthM > 0)
  )
    throw Error("Unbounded CPU preview");
  const f = frame(view.azimuth, view.elevation, width * 2, height * 2, view.widthM);
  const sun = frame(
    view.lightAzimuth ?? -55,
    view.lightElevation ?? 53,
    1792,
    1792,
    view.widthM * 1.8,
  );
  pass(pages, view, sun, sun);
  const image = new Float32Array(f.w * f.h * 3);
  const faces = pass(pages, view, f, sun, image);
  let empty = 0;
  const rgb = new Uint8Array(width * height * 3);
  for (let y = 0; y < height; y++)
    for (let x = 0; x < width; x++) {
      const k = 2 * (y * f.w + x);
      for (const t of [k, k + 1, k + f.w, k + f.w + 1])
        if (!Number.isFinite(f.z[t])) {
          empty++;
          image[3 * t] = 0.013;
          image[3 * t + 1] = 0.023;
          image[3 * t + 2] = 0.037;
        }
      for (let j = 0; j < 3; j++) {
        const i = k * 3 + j;
        rgb[(y * width + x) * 3 + j] = encoded(
          0.25 *
            (Number(image[i]) +
              Number(image[i + 3]) +
              Number(image[i + f.w * 3]) +
              Number(image[i + f.w * 3 + 3])),
        );
      }
    }
  return { rgb, width, height, faces, empty };
}
