import type { Vec3 } from "@scenurgy/contracts";
import { axes } from "./contract";

/** A bounded halo, indexed +X first. All lengths are exact binary metres.
 * Scratch storage belongs only to one invocation of the CPU extractor. */
export interface ScalarLattice {
  readonly cells: Vec3;
  readonly origin: Vec3;
  readonly spacing: Vec3;
  readonly offsets: Vec3;
  readonly values: Float64Array;
}

/** One transfer-ready, signed contour; no material or contact claims.
 * The same vertices serve any number of owning, labelled triangle sets. */
export interface VoidContour {
  readonly positions: Float32Array;
  readonly normals: Float32Array;
  readonly indices: Uint16Array;
}

// Three axis steps in all six orders: corners are monotonically related
// under bit inclusion. On either side of a shared cube face the diagonal
// runs from minimum to maximum; no parity flip or local random decider.
const halves = [
  [1, 3],
  [2, 3],
  [2, 6],
  [4, 6],
  [4, 5],
  [1, 5],
] as const;

/** @param lattice - One complete shared field, including a one-sample
 * central-difference halo. @param cap - Maximum output triangle count.
 * @param signal - Optional abort authority. No partial result escapes.
 * @returns The interpolated void-facing boundary or undefined on a limit.
 * Seven possible increasing edge vectors per lattice point let us avoid a
 * string/hash table. A 1-based writer index leaves zero for "not seen". */
export function triangulate(
  lattice: ScalarLattice,
  cap: number,
  signal?: AbortSignal,
): VoidContour | undefined {
  const { cells, spacing, origin, offsets, values } = lattice;
  const vertexLimit = Math.min(65535, 3 * cap);
  const positions = new Float32Array(vertexLimit * 3),
    normals = new Float32Array(positions.length);
  const indices = new Uint16Array(3 * cap),
    cache = new Uint16Array(7 * values.length);
  let count = 0,
    used = 0;
  const strides = Array.from(
    { length: 8 },
    (_, mask) => (mask & 1) + ((mask >> 1) & 1) * offsets[1] + (mask >> 2) * offsets[2],
  );
  const base = [0, 0, 0],
    samples = new Float64Array(8);
  let cell = 0;

  /** @param a - First corner mask. @param b - Second, opposite class.
   * @returns Shared index. Zero is rock. Move endpoint ties a single
   * substep into the void: the surface remains internal to the edge even
   * if a plane passes through an entire row of lattice points. Fractions
   * in 1/512 keep all XYZ positions exact at the signed frame limit. */
  function cut(a: number, b: number): number {
    const lo = Math.min(a, b),
      hi = Math.max(a, b),
      dir = hi - lo;
    const p = cell + Number(strides[lo]),
      q = cell + Number(strides[hi]);
    const key = 7 * p + dir - 1,
      prior = Number(cache[key]);
    if (prior) return prior - 1;
    if (count >= vertexLimit) return -1;
    const id = count++,
      start = Number(samples[lo]),
      end = Number(samples[hi]);
    cache[key] = id + 1;
    const t = Math.max(1, Math.min(511, Math.round(512 * (start / (start - end))))) / 512;
    let d = 0;
    for (const axis of axes) {
      const bit = 1 << axis;
      const delta = lo & bit ? 1 : hi & bit ? t : 0;
      positions[id * 3 + axis] = Number(base[axis]) + spacing[axis] * delta;
      // The negative gradient points towards air. Interpolate gradients
      // before normalising so the result is independent of a local fan.
      const s = offsets[axis];
      const g0 = Number(values[p - s]) - Number(values[p + s]);
      const g1 = Number(values[q - s]) - Number(values[q + s]);
      const g = ((1 - t) * g0 + t * g1) / spacing[axis];
      normals[3 * id + axis] = g;
      d += g * g;
    }
    if (d < 1e-24) {
      // At a symmetric saddle a centred gradient may vanish. The
      // oriented edge is still nonzero, and agrees across work windows.
      d = 0;
      for (const axis of axes) {
        const g = dir & (1 << axis) ? (start < 0 ? -1 : 1) * spacing[axis] : 0;
        normals[3 * id + axis] = g;
        d += g * g;
      }
    }
    const inverse = 1 / Math.sqrt(d);
    for (const axis of axes) normals[3 * id + axis] = Number(normals[3 * id + axis]) * inverse;
    return id;
  }

  /** @param a - Intersection on the reference edge, shared by both
   * triangles when a tetrahedron cuts a quadrilateral. @param b - Second
   * intersection. @param c - Third. @param inside - Void corner of that
   * edge. @param outside - Rock corner. @returns Whether the face fit. */
  function face(a: number, b: number, c: number, inside: number, outside: number): boolean {
    if (a < 0 || b < 0 || c < 0 || used >= indices.length) return false;
    const ix = 3 * a,
      jx = 3 * b,
      kx = 3 * c;
    const dx = Number(positions[jx]) - Number(positions[ix]),
      dy = Number(positions[jx + 1]) - Number(positions[ix + 1]),
      dz = Number(positions[jx + 2]) - Number(positions[ix + 2]);
    const ex = Number(positions[kx]) - Number(positions[ix]),
      ey = Number(positions[kx + 1]) - Number(positions[ix + 1]),
      ez = Number(positions[kx + 2]) - Number(positions[ix + 2]);
    // Each changed bit corresponds to one step of the signed edge vector.
    const vx = ((inside & 1) - (outside & 1)) * spacing[0];
    const vy = (((inside >> 1) & 1) - ((outside >> 1) & 1)) * spacing[1];
    const vz = ((inside >> 2) - (outside >> 2)) * spacing[2];
    const dot = (dy * ez - dz * ey) * vx + (dz * ex - dx * ez) * vy + (dx * ey - dy * ex) * vz;
    if (!dot) throw Error("Collapsed implicit face");
    indices[used++] = a;
    indices[used++] = dot > 0 ? b : c;
    indices[used++] = dot > 0 ? c : b;
    return true;
  }

  // Buffer the two classes once, not once per tetrahedron. Four equal
  // signs emit nothing; cases 1:3 and 3:1 emit one triangle. For 2:2,
  // walk the K2,2 crossing cycle, then split its **interior** diagonal.
  const air = new Uint8Array(4),
    rock = new Uint8Array(4);
  /** @param u - First axis step. @param v - First and second axis steps.
   * @returns False only if the current active volume exceeded its grant. */
  function section(u: number, v: number) {
    let n = 0,
      m = 0;
    for (let i = 0; i < 4; i++) {
      const k = i === 0 ? 0 : i === 1 ? u : i === 2 ? v : 7;
      if (Number(samples[k]) < 0) air[n++] = k;
      else rock[m++] = k;
    }
    if (!n || !m) return true;
    const inner = Number(air[0]),
      outer = Number(rock[0]);
    const a = cut(inner, outer);
    if (n === 1)
      return face(a, cut(inner, Number(rock[1])), cut(inner, Number(rock[2])), inner, outer);
    if (m === 1)
      return face(a, cut(Number(air[1]), outer), cut(Number(air[2]), outer), inner, outer);
    const i = Number(air[1]),
      j = Number(rock[1]),
      c = cut(i, j);
    return face(a, cut(i, outer), c, inner, outer) && face(a, c, cut(inner, j), inner, outer);
  }
  for (let k = 0; k < cells[2]; k++) {
    base[2] = origin[2] + k * spacing[2];
    for (let j = 0; j < cells[1]; j++) {
      signal?.throwIfAborted();
      base[1] = origin[1] + j * spacing[1];
      cell = 1 + (j + 1) * offsets[1] + (k + 1) * offsets[2];
      for (let i = 0; i < cells[0]; i++, cell++) {
        base[0] = origin[0] + i * spacing[0];
        let filled = 0;
        for (let c = 0; c < 8; c++) {
          const f = Number(values[cell + Number(strides[c])]);
          samples[c] = f;
          if (f < 0) filled++;
        }
        if (filled && filled !== 8) for (const [x, y] of halves) if (!section(x, y)) return;
      }
    }
  }
  return {
    positions: positions.slice(0, count * 3),
    normals: normals.slice(0, count * 3),
    indices: indices.slice(0, used),
  };
}
