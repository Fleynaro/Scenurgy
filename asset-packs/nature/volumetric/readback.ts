import type { GeometryBatch } from "@scenurgy/asset-sdk";
import type { Vec3 } from "@scenurgy/contracts";
import { axes, cellIndex, uv } from "./contract";
import type { Axis, Field, SubtractiveVolume } from "./contract";

type Indexed = Pick<GeometryBatch, "positions" | "indices">;
export interface DecodedVolume {
  readonly kind: "Decoded";
  readonly occupied: Uint8Array;
  readonly faces: number;
}
/** A unit square may use either diagonal, but not the same triangle twice. Ordered rendering and
 * native contacts are independent; neither stream lends triangles or outward winding to the other. */
interface Square {
  readonly sign: number;
  readonly firstMissing: number;
  paired: boolean;
}

/** @param q - Expected lattice and world-frame origin; never take the transform from candidate bits.
 * @param mesh - Final independent triangle stream. @param grant - Authoritative occupied cells and budget.
 * @param normals - If supplied, shading normals must agree with every outward oriented triangle.
 * @returns Reconstructed solid/air by *ray crossing* actual faces, not by rerunning the builder.
 * Every other axis is cross-checked, so an absent floor or an extra internal cap cannot escape X rays. */
export function readVolume(
  q: SubtractiveVolume,
  mesh: Indexed,
  grant: Field,
  normals?: Float32Array,
): DecodedVolume | "Budget" | "Invalid" {
  const { positions, indices } = mesh,
    n = q.size;
  if (
    !(positions instanceof Float32Array) ||
    !(indices instanceof Uint16Array || indices instanceof Uint32Array) ||
    !(positions.buffer instanceof ArrayBuffer) ||
    !(indices.buffer instanceof ArrayBuffer)
  )
    return "Invalid";
  if (indices.length > 6 * grant.maxFaces || positions.length > 12 * grant.maxFaces)
    return "Budget";
  if (
    !indices.length ||
    !positions.length ||
    indices.length % 6 ||
    positions.length % 3 ||
    (normals && (!(normals.buffer instanceof ArrayBuffer) || normals.length !== positions.length))
  )
    return "Invalid";
  const vertices: Vec3[] = [];
  for (let i = 0; i < positions.length; i += 3) {
    const world = (a: Axis) => (Number(positions[i + a]) * 1000 - q.originMm[a]) / q.cellMm;
    const v: Vec3 = [world(0), world(1), world(2)];
    if (!axes.every((a) => Number.isInteger(v[a]) && v[a] >= 0 && v[a] <= n[a])) return "Invalid";
    vertices.push(v);
  }
  const stride = (n[0] + 1) * (n[1] + 1) * (n[2] + 1);
  const key = (axis: Axis, p: Vec3) =>
    axis * stride + p[0] + (n[0] + 1) * (p[1] + (n[1] + 1) * p[2]);
  const faces = new Map<number, Square>(),
    used = new Uint8Array(vertices.length);
  for (let i = 0; i < indices.length; i += 3) {
    const ids = [Number(indices[i]), Number(indices[i + 1]), Number(indices[i + 2])];
    const a = vertices[Number(ids[0])],
      b = vertices[Number(ids[1])],
      c = vertices[Number(ids[2])];
    if (!a || !b || !c) return "Invalid";
    const axis = axes.find((j) => a[j] === b[j] && b[j] === c[j]);
    if (axis === undefined) return "Invalid";
    const [u, v] = uv[axis],
      lo: Vec3 = [
        Math.min(a[0], b[0], c[0]),
        Math.min(a[1], b[1], c[1]),
        Math.min(a[2], b[2], c[2]),
      ];
    if (Math.max(a[u], b[u], c[u]) - lo[u] !== 1 || Math.max(a[v], b[v], c[v]) - lo[v] !== 1)
      return "Invalid";
    const sign = (b[u] - a[u]) * (c[v] - a[v]) - (c[u] - a[u]) * (b[v] - a[v]);
    if (Math.abs(sign) !== 1) return "Invalid";
    let corners = 0;
    for (const p of [a, b, c]) corners |= 1 << (p[u] - lo[u] + 2 * (p[v] - lo[v]));
    const missing = [1, 2, 4, 8].indexOf(15 ^ corners);
    if (missing < 0) return "Invalid";
    for (const id of ids) {
      used[id] = 1;
      if (normals && !axes.every((j) => normals[3 * id + j] === (axis === j ? sign : 0)))
        return "Invalid";
    }
    const k = key(axis, lo),
      square = faces.get(k);
    // Across a valid diagonal, the two *omitted* corners are opposite (0/3 or 1/2), not neighbors.
    if (!square) faces.set(k, { sign, firstMissing: missing, paired: false });
    else if (square.paired || square.sign !== sign || square.firstMissing + missing !== 3)
      return "Invalid";
    else square.paired = true;
  }
  if (used.includes(0) || [...faces.values()].some((s) => !s.paired)) return "Invalid";

  const bits = new Uint8Array(grant.solid.length);
  for (let z = 0; z < n[2]; z++)
    for (let y = 0; y < n[1]; y++) {
      let occupancy = 0;
      for (let plane = 0; plane <= n[0]; plane++) {
        // Looking east: a west-facing triangle enters solid, an east-facing one returns to air.
        occupancy -= faces.get(key(0, [plane, y, z]))?.sign ?? 0;
        if ((occupancy !== 0 && occupancy !== 1) || (plane === n[0] && occupancy !== 0))
          return "Invalid";
        if (plane < n[0]) bits[cellIndex(n, plane, y, z)] = occupancy;
      }
    }
  const at = (p: Vec3) =>
    axes.some((j) => p[j] < 0 || p[j] >= n[j]) ? 0 : Number(bits[cellIndex(n, ...p)]);
  // The reconstructed 3-D occupancy predicts every grid-plane transition. This check sees a
  // fabricated ceiling or side wall even if it leaves the walker's centreline unaffected.
  for (const axis of axes) {
    const [u, v] = uv[axis];
    for (let plane = 0; plane <= n[axis]; plane++)
      for (let s = 0; s < n[u]; s++)
        for (let t = 0; t < n[v]; t++) {
          const after: [number, number, number] = [0, 0, 0];
          after[axis] = plane;
          after[u] = s;
          after[v] = t;
          const before: [number, number, number] = [...after];
          before[axis]--;
          if ((faces.get(key(axis, after))?.sign ?? 0) !== at(before) - at(after)) return "Invalid";
        }
  }
  // A different but watertight excavation is still not the supplied immutable spatial grant.
  if (bits.some((solid, i) => solid !== grant.solid[i])) return "Invalid";
  return { kind: "Decoded", occupied: bits, faces: faces.size };
}
