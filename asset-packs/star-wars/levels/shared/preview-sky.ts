import type { GalleryMesh } from "@scenurgy/asset-sdk";

/** Preview-only raster resolution tier; it never changes a physical asset. */
type PreviewDetail = 0 | 1 | 2;

/** An integer field rather than a PRNG: raising LOD on another assembly
 * cannot shift the tarnish on this one. @returns Unit scalar. */
export function previewSpeck(seed: number, i: number) {
  let n = Math.imul(i ^ seed, 0x27d4eb2d);
  n = Math.imul(n ^ (n >>> 15), 0x85ebca6b);
  return ((n ^ (n >>> 13)) >>> 0) / 4294967296;
}
/** @param lod - Requested preview resolution. @param seed - Repeatable stellar sample.
 * @returns One camera-relative atlas card. It is not room geometry, an optical
 * collider or a persistent astronomical object. Use the dome for wrap-around views. */
export function starfieldCard(lod: PreviewDetail = 0, seed = 37): GalleryMesh {
  const n = ([1024, 512, 256] as const)[lod],
    h = n / 2,
    rgba = new Uint8Array(n * h * 4);
  const smooth = (x: number) => x * x * (3 - 2 * x);
  const noise = (a: number, b: number) => {
    const i = Math.floor(a),
      j = Math.floor(b),
      u = smooth(a - i),
      v = smooth(b - j);
    const at = (k: number) =>
      previewSpeck(seed, k) + u * (previewSpeck(seed, k + 1) - previewSpeck(seed, k));
    const k = 419 * j + i;
    return at(k) * (1 - v) + at(k + 419) * v;
  };
  for (let y = 0; y < h; y++)
    for (let x = 0; x < n; x++) {
      const u = x / n,
        v = y / h,
        k = 4 * (x + n * y);
      const cloud =
        noise(14 * u, 7 * v) * 0.55 + noise(37 * u, 18 * v) * 0.27 + noise(107 * u, 54 * v) * 0.18;
      const d = v - 0.45 - 0.212 * Math.sin(u * 6.28 + 0.45) - 0.08 * (cloud - 0.5);
      const mist = (cloud * cloud) / (1 + 37 * d * d);
      const rim = 1 / (1 + 388 * (v - 0.66 + 0.6 * u - 0.21) ** 2 + 53 * (u - 0.39) ** 2);
      const sparkle = previewSpeck(seed + 1, k) * 4;
      rgba[k] = Math.min(247, 3 + mist * 50 + rim * 110 + sparkle);
      rgba[k + 1] = Math.min(234, 5 + mist * 43 + rim * 76 + sparkle);
      rgba[k + 2] = Math.min(246, 11 + mist * 107 + rim * 82 + sparkle);
      rgba[k + 3] = 255;
    }
  // Splats include the occasional bright outlier. One mesh and one pixel
  // field cover the vista, not one object or draw call per luminous point.
  for (let i = 0; i < n * 3; i++) {
    const x = Math.floor(previewSpeck(seed, i * 3) * n),
      y = Math.floor(previewSpeck(seed, i * 3 + 1) * h),
      v = previewSpeck(seed, i * 3 + 2);
    for (let j = -1; j <= 1; j++)
      for (let k = -1; k <= 1; k++) {
        const u = x + j,
          t = y + k;
        if (u < 0 || u >= n || t < 0 || t >= h) continue;
        const lum = (68 + v * v * 186) / (1 + (j * j + k * k) * (6 + 31 * (1 - v)));
        for (let a = 0; a < 3; a++) {
          const q = 4 * (u + n * t) + a;
          rgba[q] = Math.min(255, (rgba[q] ?? 0) + lum * (0.87 + a * 0.064));
        }
      }
  }
  return {
    part: "optical.sky",
    material: "main.preview",
    color: [1, 1, 1],
    unlit: true,
    background: true,
    positions: new Float32Array([
      -1.63, -0.815, -1, 1.63, -0.815, -1, 1.63, 0.815, -1, -1.63, 0.815, -1,
    ]),
    indices: new Uint16Array([0, 1, 2, 0, 2, 3]),
    surfaceMap: { width: n, height: h, rgba, uv: new Float32Array([0, 1, 1, 1, 1, 0, 0, 0]) },
  };
}

/** @param lod - Raster resolution. @param seed - Same stable sample key as the card.
 * @returns A single inward-facing sphere for rooms with wrap-around windows. */
export function starfieldDome(lod: PreviewDetail, seed = 681): GalleryMesh {
  const base = starfieldCard(lod, seed);
  const map = base.surfaceMap;
  if (!map) throw RangeError("Missing preview sky map");
  // The source card has unconnected left and right borders. Match only the
  // narrow rim where the spherical texture wraps; preserve the star field
  // everywhere else and keep the seam aft, behind the usual viewer.
  const fade = Math.max(2, Math.floor(map.width / 20));
  for (let y = 0; y < map.height; y++) {
    for (let x = 0; x < fade; x++) {
      const t = (1 - x / fade) ** 2 / 2;
      const a = 4 * (y * map.width + x);
      const b = 4 * ((y + 1) * map.width - 1 - x);
      for (let channel = 0; channel < 3; channel++) {
        const l = map.rgba[a + channel] ?? 0;
        const r = map.rgba[b + channel] ?? 0;
        map.rgba[a + channel] = Math.round(l * (1 - t) + r * t);
        map.rgba[b + channel] = Math.round(r * (1 - t) + l * t);
      }
    }
  }
  const cols = 32,
    rows = 12,
    stride = cols + 1;
  const vertexCount = stride * (rows + 1);
  const positions = new Float32Array(vertexCount * 3);
  const uv = new Float32Array(vertexCount * 2);
  const triangles: number[] = [];
  let v = 0;
  for (let y = 0; y <= rows; y++) {
    const fracY = y / rows;
    const pitch = (fracY - 0.5) * Math.PI;
    for (let x = 0; x <= cols; x++) {
      const fracX = x / cols;
      const yaw = (fracX - 0.25) * 2 * Math.PI;
      positions.set(
        [Math.cos(yaw) * Math.cos(pitch), Math.sin(pitch), Math.sin(yaw) * Math.cos(pitch)],
        3 * v,
      );
      uv.set([fracX, 1 - fracY], 2 * v);
      if (x < cols && y < rows) {
        const next = v + stride;
        // Interior viewing, with one triangle per cell touching a pole.
        if (y > 0) triangles.push(v, v + 1, next);
        if (y < rows - 1) triangles.push(v + 1, next + 1, next);
      }
      v++;
    }
  }
  return { ...base, positions, indices: new Uint16Array(triangles), surfaceMap: { ...map, uv } };
}
