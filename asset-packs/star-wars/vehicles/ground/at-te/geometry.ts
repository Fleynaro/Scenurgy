import type { GeometryBatch, SurfaceRange } from "@scenurgy/asset-sdk";
import { parseLocalId } from "@scenurgy/contracts";
import type { Level } from "@scenurgy/asset-sdk/skinned-mesh";
import { inflate } from "./inflate";
import { retainedUpper, shell } from "./shell";
import { tone, type Paint } from "./paint";
import type { Controls } from "./parameters";

/** Survey record; vertex/index counts refer only to this material island.
 * The bone identifies its semantic parent; actual skin weights are distinct. */
export type Island = readonly [
  id: string,
  joint: number,
  paint: Paint,
  last: Level,
  vertices: number,
  indices: number,
  role: string,
];

const layers = [
  () => import("./trim"),
  () => import("./details"),
  () => import("./frame"),
] as const;
const local = (id: string) => parseLocalId(id, "/at-te");
/** XYZ position, XYZ normal, four float weights, four byte joint numbers,
 * and one byte for dominant chart axis. Indices are island-local Uint16. */
const stride = 45;

/** @param tier - An additive band, not a whole duplicate model.
 * @param signal - Abort at island boundaries, before large allocations.
 * @returns Offsets into this call's private uncompressed member,
 * including the original authoring order for deterministic draws. */
async function layer(tier: Level, signal: AbortSignal) {
  const { data, size } = await layers[tier]();
  const view = await inflate(data, size);
  let offset = 0;
  const records = shell
    .map((row, ordinal) => ({ row, ordinal }))
    .filter(({ row }) => row[3] === tier)
    .map(({ row, ordinal }) => {
      signal.throwIfAborted();
      const start = offset;
      offset += stride * row[4] + 2 * row[5];
      return { row, view, start, ordinal };
    });
  if (offset !== size) throw Error("Incomplete AT-TE layer");
  return records;
}

/** @param p - Admitted uniform scale, surface seed and coating properties.
 * @param level - Demand, where zero retains all 60,997 reference triangles.
 * @param signal - Worker cancellation fence. @returns A single draw per
 * finish while preserving the original four influences and pick ranges. */
export async function geometry(
  p: Controls,
  level: Level,
  signal: AbortSignal,
): Promise<GeometryBatch[]> {
  const needed = ([2, 1, 0] as const).filter((i) => i >= level);
  // The upper seam islands now travel with structural Far. Keep their
  // original Mid order in the draw so Near and Mid witnesses preserve
  // all positions, indices, skin, UV charts and pick ranges byte-for-byte.
  const islands = (await Promise.all(needed.map((i) => layer(i, signal)))).flat();
  const order = (row: Island) => (retainedUpper.has(row[0]) ? 1 : row[3]);
  islands.sort((a, b) => order(b.row) - order(a.row) || a.ordinal - b.ordinal);
  const paints = new Set(islands.map((record) => record.row[2]));
  return [...paints].map((paint) => {
    const group = islands.filter((record) => record.row[2] === paint);
    const nv = group.reduce((n, { row }) => n + row[4], 0),
      ni = group.reduce((n, { row }) => n + row[5], 0);
    const uv = new Float32Array(nv * 2);
    const positions = new Float32Array(nv * 3),
      normals = new Float32Array(nv * 3),
      colors = new Float32Array(nv * 4);
    const joints = new Float32Array(nv * 4),
      weights = new Float32Array(nv * 4);
    const indices = nv <= 65535 ? new Uint16Array(ni) : new Uint32Array(ni);
    const surfaces: SurfaceRange[] = [];
    let base = 0,
      cursor = 0;
    for (const { row, view, start } of group) {
      signal.throwIfAborted();
      const [id, bone, , , vertices, count] = row;
      let code = bone;
      for (const c of id) code = Math.imul(code, 31) + c.charCodeAt(0);
      const pigment = 1 - p.contrast * tone(code, 1, p.seed) * 0.24;
      // Each island stores columns, not interleaved attributes. A normal
      // starts after 12N bytes, weights after 24N, joint numbers after
      // 40N and chart labels after 44N. Triangle indices start after 45N.
      const indexStart = start + vertices * stride;
      for (let i = 0; i < vertices; i++) {
        const k = base + i;
        const xyz = start + i * 12;
        const x = view.getFloat32(xyz, true),
          y = view.getFloat32(xyz + 4, true),
          z = view.getFloat32(xyz + 8, true);
        // Dust is pigment at pad height in bind space; never a baked shadow.
        const dirt =
          p.dust *
          Math.max(0, 1 - y / 2.2) *
          (0.49 + 0.4 * tone(Math.floor(x * 5), Math.floor(z * 5), p.seed));
        colors[k * 4] = pigment * (1 - 0.45 * dirt);
        colors[k * 4 + 1] = pigment * (1 - 0.68 * dirt);
        colors[k * 4 + 2] = pigment * (1 - dirt);
        colors[k * 4 + 3] = 1;
        // Split at dominant-face boundaries in the offline survey. Keep
        // horizontal plates aligned along +Z, vertical runoff along -Y.
        // The shell panel field spans 8m, with smaller cells on limb plates.
        const axis = view.getUint8(start + 44 * vertices + i);
        const size = paint === "armor" ? 8 : 4;
        uv[2 * k] = 0.5 + (axis === 0 ? z : x) / size;
        uv[2 * k + 1] = 0.5 - (axis === 1 ? z : y) / size;
        positions[3 * k] = x * p.scale;
        positions[3 * k + 1] = y * p.scale;
        positions[3 * k + 2] = z * p.scale;
        for (let j = 0; j < 3; j++)
          normals[3 * k + j] = view.getFloat32(xyz + 12 * vertices + 4 * j, true);
        for (let j = 0; j < 4; j++) {
          weights[4 * k + j] = view.getFloat32(start + 24 * vertices + i * 16 + j * 4, true);
          joints[4 * k + j] = view.getUint8(start + 40 * vertices + i * 4 + j);
        }
      }
      surfaces.push({ firstIndex: cursor, indexCount: count, slot: local(id) });
      for (let i = 0; i < count; i++)
        indices[cursor++] = base + view.getUint16(indexStart + 2 * i, true);
      base += vertices;
    }
    return {
      id: local(paint),
      positions,
      normals,
      colors,
      indices,
      skin: { indices: joints, weights, morphs: [] },
      surfaces,
      mapping: { kind: "uv0", uv },
    };
  });
}
