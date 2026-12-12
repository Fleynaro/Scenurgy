import type { FaceGrid, FaceSheet } from "./lattice";
import { bases, checkSheetBoundary, latticeVertices, requireSheet, stride } from "./lattice";

/** @param grid - Exact half-cell representable lattice. @param source - One
 * verified owner, material and part, with one outward quad per exposed cell.
 * @returns A strictly smaller presentation or undefined when no rectangular
 * patches pay off. This is not a new version of the sealed construction.
 *
 * A single coarse quad would leave T-junctions on a neighboring wall.
 * Keep every original edge along the perimeter and fan to the centre
 * only when this actually removes triangles. Faces within any concavity
 * or opening are never inferred from the extremes of a row. */
export function reduceSheet(grid: FaceGrid, source: FaceSheet): FaceSheet | undefined {
  const { point, plane } = latticeVertices(grid, source);
  const n = source.indices.length / 6;
  requireSheet(Number.isInteger(n) && point.length === 4 * n);
  const masks = new Map<number, Uint8Array>();
  // Only the exact level-zero independent quads may seed a mask. The
  // verifier below reads both triangle streams and knows nothing of them.
  for (let i = 0; i < n; i++) {
    const offset = i * 4,
      side = Number(plane[offset]),
      a = Number(point[offset]);
    requireSheet([0, 1, 2, 0, 2, 3].every((j, k) => source.indices[6 * i + k] === offset + j));
    const reverse = Math.floor(side / 33) % 2 === 1;
    const x = a % stride,
      y = Math.floor(a / stride);
    requireSheet(
      x < 64 &&
        y < 64 &&
        x % 2 === 0 &&
        y % 2 === 0 &&
        point[offset + 1] === a + (reverse ? 2 * stride : 2) &&
        point[offset + 2] === a + 2 + 2 * stride &&
        point[offset + 3] === a + (reverse ? 2 : 2 * stride) &&
        plane[offset + 1] === side &&
        plane[offset + 2] === side &&
        plane[offset + 3] === side,
    );
    const mask = masks.get(side) ?? new Uint8Array(32 * 32);
    const at = x / 2 + 32 * (y / 2);
    requireSheet(mask[at] === 0);
    mask[at] = 1;
    masks.set(side, mask);
  }
  const positions = new Float32Array(source.positions.length),
    normals = new Float32Array(positions.length),
    indices = new Uint16Array(source.indices.length),
    vertices = new Uint16Array(stride * stride);
  let count = 0,
    cursor = 0;
  for (const [side, mask] of masks) {
    const basis = bases[Math.floor(side / 66)];
    requireSheet(!!basis);
    const [axis, u, v] = basis;
    const sign = Math.floor(side / 33) % 2 === 0 ? 1 : -1;
    vertices.fill(0);
    // Weld only coplanar vertices of this one signed face. Split normals
    // on a sharp stone edge remain separate, exactly as in the source.
    const add = (x: number, y: number): number => {
      const at = 2 * (x + y * stride),
        known = Number(vertices[at]);
      if (known) return known - 1;
      const out = count++,
        { originMm, cellMm } = grid;
      vertices[at] = out + 1;
      positions[3 * out + axis] = (originMm[axis] + (side % 33) * cellMm) / 1000;
      positions[3 * out + u] = (originMm[u] + x * cellMm) / 1000;
      positions[3 * out + v] = (originMm[v] + y * cellMm) / 1000;
      normals[3 * out + axis] = sign;
      return out;
    };
    function triangle(a: number, b: number, c: number) {
      indices[cursor++] = a;
      indices[cursor++] = sign === 1 ? b : c;
      indices[cursor++] = sign === 1 ? c : b;
    }
    for (let i = 0; i < mask.length; i++) {
      if (!mask[i]) continue;
      const x = i % 32,
        y = Math.floor(i / 32);
      let w = 1,
        h = 1;
      while (x + w < 32 && mask[i + w]) w++;
      while (y + h < 32 && mask.subarray(i + h * 32, i + h * 32 + w).every((cell) => cell === 1))
        h++;
      for (let j = 0; j < h; j++) mask.fill(0, i + j * 32, i + j * 32 + w);
      if (w * h <= w + h) {
        for (let b = y; b < y + h; b++)
          for (let a = x; a < x + w; a++) {
            const p = add(a, b),
              q = add(a + 1, b + 1);
            triangle(p, add(a + 1, b), q);
            triangle(p, q, add(a, b + 1));
          }
      } else {
        const centre = add(x + w / 2, y + h / 2);
        for (let a = x; a < x + w; a++) {
          triangle(centre, add(a, y), add(a + 1, y));
          triangle(centre, add(a + 1, y + h), add(a, y + h));
        }
        for (let b = y; b < y + h; b++) {
          triangle(centre, add(x + w, b), add(x + w, b + 1));
          triangle(centre, add(x, b + 1), add(x, b));
        }
      }
    }
  }
  requireSheet(cursor <= indices.length && count <= point.length);
  if (cursor === indices.length) return;
  const candidate = {
    positions: positions.slice(0, count * 3),
    normals: normals.slice(0, count * 3),
    indices: indices.slice(0, cursor),
  };
  checkSheetBoundary(grid, source, candidate);
  return candidate;
}
