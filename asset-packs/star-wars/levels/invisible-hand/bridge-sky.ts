import type { GalleryMesh } from "@scenurgy/asset-sdk";
import { mainHangarBackdrop } from "./main-hangar";

/** Use one camera-relative sky draw around the panoramic visor.
 * A single backdrop card works for the hangar's one flight opening, but
 * disappears from the side and forward glazing when a bridge camera turns.
 * Reuse the atlas, not a second physical shell and not one mesh per star. */
export function bridgeSky(lod: 0 | 1 | 2, seed = 681): GalleryMesh {
  const base = mainHangarBackdrop(lod, seed);
  const map = base.surfaceMap;
  if (!map) throw RangeError("Missing bridge preview sky map");
  // The source card has unconnected left and right borders. Match only the
  // narrow rim where the spherical texture wraps; preserve the star field
  // everywhere else and keep the seam aft, away from the panoramic visor.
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
