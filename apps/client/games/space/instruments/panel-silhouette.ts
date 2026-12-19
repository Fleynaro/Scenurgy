import type { GalleryMesh } from "@scenurgy/asset-sdk";
export const scopeResolution = 48;
/** Fixed-size orthographic top projection. Empty bits remain genuinely empty:
 * gaps between wings and engine nacelles do not turn into a convex blob. */
export interface HullIcon {
  readonly pixels: Uint8Array;
  /** Model half width/length in texture coordinates, including the mask margin. */
  readonly halfUV: readonly [number, number];
}
/** Map a normalized authored contact onto the very same silhouette as the pixels. */
export function impactUV(
  icon: HullIcon,
  local: { x: number; z: number },
): readonly [number, number] {
  return [0.5 - local.x * icon.halfUV[0], 0.5 - local.z * icon.halfUV[1]];
}
type V = readonly [number, number, number];
/** Project exact indexed stock of a fleet model centred on its physics box.
 * +Z (nose) points up, +X left, as in the actual right-handed pilot camera.
 * Run once per distinct ship in the assembly worker, never on a render tick. */
export function hullIcon(meshes: readonly GalleryMesh[], center: V, half: V): HullIcon {
  const n = scopeResolution,
    pixels = new Uint8Array(n * n),
    s = (n - 3) / (2 * Math.max(half[0], half[2], 1e-6));
  const edge = (x: number, y: number, a: number, b: number, c: number, d: number) =>
    (x - a) * (d - b) - (y - b) * (c - a);
  for (const mesh of meshes) {
    if (mesh.background || mesh.nonSolid || mesh.opticalBeam || mesh.unlit) continue;
    const projected = new Float32Array((mesh.positions.length / 3) * 2),
      p = mesh.positions;
    for (let j = 0; j < p.length / 3; j++) {
      projected[2 * j] = n / 2 - (Number(p[3 * j]) - center[0]) * s;
      projected[2 * j + 1] = n / 2 - (Number(p[3 * j + 2]) - center[2]) * s;
    }
    const ids = mesh.indices;
    for (let j = 0; j < ids.length; j += 3) {
      const u = Number(ids[j]) * 2,
        v = Number(ids[j + 1]) * 2,
        w = Number(ids[j + 2]) * 2,
        ax = Number(projected[u]),
        ay = Number(projected[u + 1]),
        bx = Number(projected[v]),
        by = Number(projected[v + 1]),
        cx = Number(projected[w]),
        cy = Number(projected[w + 1]);
      const area = edge(cx, cy, ax, ay, bx, by);
      if (Math.abs(area) < 1e-6) continue;
      const xmin = Math.max(0, Math.ceil(Math.min(ax, bx, cx) - 0.5)),
        xmax = Math.min(n - 1, Math.floor(Math.max(ax, bx, cx) - 0.5)),
        ymin = Math.max(0, Math.ceil(Math.min(ay, by, cy) - 0.5)),
        ymax = Math.min(n - 1, Math.floor(Math.max(ay, by, cy) - 0.5));
      const sign = Math.sign(area);
      for (let y = ymin; y <= ymax; y++)
        for (let x = xmin; x <= xmax; x++) {
          const k = y * n + x;
          if (
            !pixels[k] &&
            sign * edge(x + 0.5, y + 0.5, ax, ay, bx, by) >= 0 &&
            sign * edge(x + 0.5, y + 0.5, bx, by, cx, cy) >= 0 &&
            sign * edge(x + 0.5, y + 0.5, cx, cy, ax, ay) >= 0
          )
            pixels[k] = 1;
        }
    }
  }
  return { pixels, halfUV: [(half[0] * s) / n, (half[2] * s) / n] };
}
