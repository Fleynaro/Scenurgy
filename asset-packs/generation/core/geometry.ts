import type { Bounds, Page, XZ } from "../contracts";

export const PAGE_SIZE = 128;
export const LIMITS = Object.freeze({
  coordinate: 1_048_576,
  pageIndex: 8192,
  features: 2048,
  vertices: 16_384,
  verticesPerFeature: 256,
  riverContinuations: 64,
  roadContinuations: 48,
  required: 128,
  candidates: 64,
  instancesPerPage: 2048,
  pageBytes: 16 * 1024 * 1024,
  residentBytes: 96 * 1024 * 1024,
  visiblePages: 9,
  dependencyPages: 16,
  floor: 16,
  sourceBytes: 1_048_576,
});

export const owner = (p: XZ): Page => ({
  x: Math.floor(p.x / PAGE_SIZE) || 0,
  z: Math.floor(p.z / PAGE_SIZE) || 0,
});

export function pageBounds(page: Page): Bounds {
  return {
    min: { x: page.x * PAGE_SIZE, z: page.z * PAGE_SIZE },
    max: { x: (page.x + 1) * PAGE_SIZE, z: (page.z + 1) * PAGE_SIZE },
  };
}

export function inBounds(bounds: Bounds, p: XZ): boolean {
  return p.x >= bounds.min.x && p.x < bounds.max.x && p.z >= bounds.min.z && p.z < bounds.max.z;
}

export function boundsOf(points: readonly XZ[]): Bounds {
  if (!points.length) throw new Error("Cannot measure empty geometry");
  let minX = Infinity;
  let minZ = Infinity;
  let maxX = -Infinity;
  let maxZ = -Infinity;
  for (const { x, z } of points) {
    minX = Math.min(minX, x);
    minZ = Math.min(minZ, z);
    maxX = Math.max(maxX, x);
    maxZ = Math.max(maxZ, z);
  }
  return { min: { x: minX, z: minZ }, max: { x: maxX, z: maxZ } };
}

export function segmentDistance(p: XZ, a: XZ, b: XZ): number {
  const dx = b.x - a.x;
  const dz = b.z - a.z;
  const length2 = dx * dx + dz * dz;
  const t = length2 ? Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.z - a.z) * dz) / length2)) : 0;
  return Math.hypot(p.x - a.x - t * dx, p.z - a.z - t * dz);
}

/** Query tolerance in world metres. Admission still uses exact topology. */
const polygonEdgeEpsilon = 1e-8;

/** @param p - Metric origin of the positive-X ray.
 * @param a - Leading oriented edge endpoint.
 * @param b - Trailing oriented edge endpoint.
 * @returns Whether this half-open crossing changes the parity. Shared
 * vertex heights count from one side only; horizontal edges never cross. */
function crossesPolygonRay(p: XZ, a: XZ, b: XZ): boolean {
  return a.z > p.z !== b.z > p.z && p.x < a.x + ((b.x - a.x) * (p.z - a.z)) / (b.z - a.z);
}

// This query is for bounded placement, not for admitting authored topology.
export function pointInPolygon(p: XZ, vertices: readonly XZ[]): boolean {
  let inside = false;
  let a = vertices.at(-1);
  if (!a) return false;
  for (const b of vertices) {
    if (segmentDistance(p, a, b) < polygonEdgeEpsilon) return true;
    if (crossesPolygonRay(p, a, b)) inside = !inside;
    a = b;
  }
  return inside;
}

/** @param p - Metric world point.
 * @param vertices - Ordered polygon vertices, with an implicit closing edge.
 * @returns Euclidean distance to the closest edge, negative inside or on
 * the edge (including negative zero at a vertex), or +Infinity for no edges.
 * Reuse the same projection for distance and the boundary classification:
 * a second closest-edge pass cannot improve the signed shoreline sample. */
export function signedPolygonDistance(p: XZ, vertices: readonly XZ[]): number {
  let a = vertices.at(-1);
  if (!a) return Infinity;
  let inside = false, closest = Infinity;
  for (const b of vertices) {
    closest = Math.min(closest, segmentDistance(p, a, b));
    if (crossesPolygonRay(p, a, b)) inside = !inside;
    a = b;
  }
  return inside || closest < polygonEdgeEpsilon ? -closest : closest;
}

// Each feature has an independent stream; enumerating a different page or
// adding an unrelated feature cannot consume an existing feature's random bits.
export function dice(seed: number, key: string): number {
  let h = Math.imul(0x811c9dc5 ^ (seed | 0), 0x01000193) ^ Math.floor(seed / 0x100000000);
  for (let i = 0; i < key.length; ++i) h = Math.imul(h ^ key.charCodeAt(i), 0x01000193);
  h = Math.imul(h ^ (h >>> 16), 0x85ebca6b);
  h = Math.imul(h ^ (h >>> 13), 0xc2b2ae35);
  return ((h ^ (h >>> 16)) >>> 0) / 0x100000000;
}

/** @param page - Aligned lower signed corner of a two-by-two survey.
 * @returns Clamped physical extent at the outermost admitted+ edge. */
export function sectorBounds(page: Page): Bounds {
  return {
    min: pageBounds(page).min,
    max: pageBounds({
      x: Math.min(page.x + 1, LIMITS.pageIndex),
      z: Math.min(page.z + 1, LIMITS.pageIndex),
    }).max,
  };
}

/** @param page - Observer's centre in signed pages. @param distance -
 * Radius in whole 128 m pages. @returns Square clipped to the address
 * domain. The visual apron never invents terrain beyond the world limit. */
export function landscapeBounds(page: Page, distance: number): Bounds {
  const lower = (n: number) => Math.max(-LIMITS.pageIndex, n - distance) * PAGE_SIZE;
  const upper = (n: number) => (Math.min(LIMITS.pageIndex, n + distance) + 1) * PAGE_SIZE;
  return {
    min: { x: lower(page.x), z: lower(page.z) },
    max: { x: upper(page.x), z: upper(page.z) },
  };
}

/** @param page - Observer's centre. @param ring - Populated survey radius.
 * @returns A controlled-resolution extension, not another native window. */
export function apronBounds(page: Page, ring: 3 | 5): Bounds {
  return landscapeBounds(page, ring === 5 ? 19 : 13);
}
