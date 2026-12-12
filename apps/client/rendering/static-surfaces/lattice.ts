import type { GeometryBatch } from "@scenurgy/asset-sdk";
import type { Vec3 } from "@scenurgy/contracts";

/** One already authorized rectilinear sheet's grid, in the sealed frame.
 * Only a host that checked one owner, part and slot may compare two sheets. */
export interface FaceGrid {
  readonly originMm: Vec3;
  readonly size: Vec3;
  readonly cellMm: number;
}
export type FaceSheet = Pick<GeometryBatch, "positions" | "indices" | "normals">;
export const bases = [
  [0, 1, 2],
  [1, 2, 0],
  [2, 0, 1],
] as const;
const maxVertices = 8192,
  maxIndices = 12288;
// Half-cell lattice: the largest coordinate is 64, so each face-plane
// vertex fits in 65², including any exact centre of an odd-width rectangle.
export const stride = 65;
const points = stride * stride;
const triple = (p: readonly number[]) => p.length === 3;
export const sheetLimit = maxVertices * 24 + maxIndices * 2;

export function requireSheet(valid: boolean): asserts valid {
  if (!valid) throw new RangeError("Incompatible lattice sheet");
}

/** @param grid - Verified scale and frame origin. @param mesh - One material, flat shading.
 * @returns Axis/sign/plane and two-dimensional half-cell coordinates for each
 * vertex. Bind the orientation to the actual normal; a cap and its opposite
 * must never cancel each other across distinct directed planes. */
export function latticeVertices(grid: FaceGrid, mesh: FaceSheet) {
  const { size, cellMm, originMm } = grid;
  const { positions, normals, indices } = mesh;
  requireSheet(
    [125, 250, 500, 1000, 2000].includes(cellMm) &&
      triple(size) &&
      triple(originMm) &&
      bases.every(
        ([a]) =>
          Number.isSafeInteger(size[a]) &&
          size[a] > 0 &&
          size[a] <= 32 &&
          originMm[a] % 125 === 0 &&
          Math.abs(originMm[a]) <= 128000 &&
          Math.abs(originMm[a] + size[a] * cellMm) <= 128000,
      ) &&
      size[0] * size[1] * size[2] <= 8192 &&
      positions instanceof Float32Array &&
      normals instanceof Float32Array &&
      indices instanceof Uint16Array &&
      indices.length > 0 &&
      indices.length % 3 === 0 &&
      indices.length <= maxIndices &&
      positions.length % 3 === 0 &&
      positions.length <= 3 * maxVertices &&
      positions.length === normals.length &&
      [positions, normals, indices].every(
        (a) =>
          a.buffer instanceof ArrayBuffer &&
          a.byteOffset === 0 &&
          a.byteLength === a.buffer.byteLength,
      ),
  );
  const count = positions.length / 3;
  const plane = new Uint8Array(count),
    point = new Uint16Array(count);
  for (let i = 0; i < count; i++) {
    const b = i * 3;
    const basis = bases.find(([a]) => Math.abs(Number(normals[b + a])) === 1);
    requireSheet(!!basis);
    const [a, u, v] = basis;
    requireSheet(normals[b + u] === 0 && normals[b + v] === 0);
    const twice = (axis: 0 | 1 | 2) =>
      (2 * (Number(positions[b + axis]) * 1000 - originMm[axis])) / cellMm;
    const w = twice(a) / 2,
      x = twice(u),
      y = twice(v);
    requireSheet(
      Number.isInteger(w) &&
        w >= 0 &&
        w <= size[a] &&
        Number.isInteger(x) &&
        x >= 0 &&
        x <= 2 * size[u] &&
        Number.isInteger(y) &&
        y >= 0 &&
        y <= 2 * size[v],
    );
    plane[i] = (2 * a + (normals[b + a] === 1 ? 0 : 1)) * 33 + w;
    point[i] = x + y * stride;
  }
  return { point, plane };
}

/** Check the actual triangle chain, independently of the reduction
 * algorithm. In each oriented plane an internal edge is used once in
 * each direction. Keep every other edge, including hole perimeters and
 * original subdivision points; no tolerance or perimeter simplification. */
function boundary(grid: FaceGrid, mesh: FaceSheet) {
  const { point, plane } = latticeVertices(grid, mesh),
    { indices } = mesh;
  const used = new Uint8Array(point.length),
    edges = new Float64Array(indices.length);
  let cursor = 0;
  // The scalar key (plane, low, high, direction) is < 2^33 exactly.
  // Sorting avoids a string-keyed edge graph and caps storage at 96 KiB.
  const edge = (sheet: number, a: number, b: number) => {
    edges[cursor++] =
      2 * ((sheet * points + Math.min(a, b)) * points + Math.max(a, b)) + (a < b ? 0 : 1);
  };
  for (let i = 0; i < indices.length; i += 3) {
    const a = Number(indices[i]),
      b = Number(indices[i + 1]),
      c = Number(indices[i + 2]);
    const side = plane[a];
    requireSheet(side !== undefined && side === plane[b] && side === plane[c]);
    used[a] = used[b] = used[c] = 1;
    const p = Number(point[a]),
      q = Number(point[b]),
      r = Number(point[c]);
    const area =
      ((q % stride) - (p % stride)) * (Math.floor(r / stride) - Math.floor(p / stride)) -
      ((r % stride) - (p % stride)) * (Math.floor(q / stride) - Math.floor(p / stride));
    requireSheet(Math.floor(side / 33) % 2 === 0 ? area > 0 : area < 0);
    edge(side, p, q);
    edge(side, q, r);
    edge(side, r, p);
  }
  requireSheet(!used.includes(0));
  edges.sort();
  let size = 0;
  for (let i = 0; i < edges.length; i++) {
    const current = Number(edges[i]),
      next = edges[i + 1];
    requireSheet(current !== next);
    if (current % 2 === 0 && next === current + 1) {
      requireSheet(edges[i + 2] !== next);
      i++;
    } else edges[size++] = current;
  }
  return edges.subarray(0, size);
}

/** @param grid - One captured construction frame. @param source - Independent sealed accepted sheet.
 * @param candidate - Detached replacement vertices, normals and indices.
 * Equal oriented boundaries imply equal winding number off the edges in
 * every plane. Positive projected triangles make this the actual coverage
 * multiplicity; overlaps cannot pay for a gap elsewhere. A hole, hidden
 * face, changed contact rim or new T-junction changes the edge sequence.
 * Throws before any visible change. Never certifies native collision. */
export function checkSheetBoundary(grid: FaceGrid, source: FaceSheet, candidate: FaceSheet): void {
  const old = boundary(grid, source),
    next = boundary(grid, candidate);
  requireSheet(old.length === next.length && old.every((edge, i) => edge === next[i]));
}
