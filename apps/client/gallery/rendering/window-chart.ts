import type { GalleryMesh } from "@scenurgy/asset-sdk";
import { effectiveStock } from "./physical-surface";

/** @param source - One material batch, not necessarily all the same kind of glass.
 * @returns True only for an explicitly declared exterior occurrence. */
export function showsWindows(source: GalleryMesh) {
  return (
    effectiveStock(source) === "glass" &&
    !!source.normals &&
    !!source.surfaces?.some((s) => s.windowOpening)
  );
}

/** @param a - Admitted mesh data. @param at - Exact scalar offset.
 * @returns Checked value. Never redirect an invalid face to vertex zero. */
function scalar(a: ArrayLike<number>, at: number) {
  const value = a[at];
  if (value === undefined) throw Error("Invalid facade quad.");
  return value;
}

interface Bounds {
  x: number;
  z: number;
  left: number;
  right: number;
  bottom: number;
  top: number;
  room: number;
}

/** @param source - Sealed presentation data, never modified.
 * @returns An optional single vec4 stream for a glass draw. Positive w is
 * the packed room use and seed; zero leaves other stock (e.g. a door in the same
 * material) untouched. Negative w suppresses backing faces of a solid
 * pane, never the front of a neighbour.
 *
 * The provider has already identified each exterior quad. Project only
 * those six indices onto its actual horizontal tangent and +Y. All the
 * lights of a divided sash share the same frame, even when a mullion
 * crosses the middle. The unmodified point on the actual glass determines
 * the ray origin; never advance a view ray along the façade or sample a
 * neighbouring room at a grazing angle. No per-vertex data crosses the
 * Worker boundary or participates in the signed recipe. */
export function windowChart(source: GalleryMesh) {
  const { surfaces, normals, positions, indices } = source;
  if (!surfaces || !normals || !showsWindows(source)) return;
  const charts = new Map<number, Bounds>();
  const coords = new Float32Array((positions.length / 3) * 4);
  for (const { windowOpening, windowRoom, firstIndex, indexCount } of surfaces) {
    if (!windowOpening) continue;
    const end = firstIndex + indexCount,
      first = end - 6;
    if (first < firstIndex || end > indices.length) continue;
    const vertex = scalar(indices, first) * 3;
    const x = scalar(normals, vertex + 2),
      z = -scalar(normals, vertex);
    if (x * x + z * z < 0.999) continue;
    let c = charts.get(windowOpening);
    if (!c) {
      c = {
        x,
        z,
        left: Infinity,
        right: -Infinity,
        bottom: Infinity,
        top: -Infinity,
        room: windowRoom ?? 0,
      };
      charts.set(windowOpening, c);
    }
    if (x * c.x + z * c.z < 0.9999) continue;
    // A malformed divided sash must never put two styles on the same chart.
    if (c.room !== (windowRoom ?? 0)) c.room = 0;
    for (let j = first; j < end; j++) {
      const at = scalar(indices, j) * 3;
      const u = scalar(positions, at) * c.x + scalar(positions, at + 2) * c.z;
      const v = scalar(positions, at + 1);
      c.left = Math.min(u, c.left);
      c.right = Math.max(u, c.right);
      c.bottom = Math.min(v, c.bottom);
      c.top = Math.max(v, c.top);
    }
  }
  for (const { windowOpening, firstIndex, indexCount } of surfaces) {
    if (!windowOpening) continue;
    const c = charts.get(windowOpening);
    if (!c) continue;
    const width = c.right - c.left,
      height = c.top - c.bottom;
    const end = firstIndex + indexCount,
      first = end - 6;
    if (first < firstIndex || end > indices.length || width < 0.01 || height < 0.01) continue;
    const start = scalar(indices, first) * 3;
    if (scalar(normals, start + 2) * c.x - scalar(normals, start) * c.z < 0.9999) continue;
    for (let j = firstIndex; j < first; j++) coords[scalar(indices, j) * 4 + 3] = -1;
    for (let j = first; j < end; j++) {
      const index = scalar(indices, j),
        p = 3 * index;
      coords[index * 4] =
        (scalar(positions, p) * c.x + scalar(positions, p + 2) * c.z - c.left) / width;
      coords[index * 4 + 1] = (scalar(positions, p + 1) - c.bottom) / height;
      coords[index * 4 + 2] = width / height;
      // The intervals [2*room, 2*room+1] stay disjoint after float32
      // rounding. Seed affects appearance, not sash identity above.
      coords[index * 4 + 3] = 2 * c.room + windowOpening / 16777216;
    }
  }
  return coords;
}
