import type { GeometryBatch, SurfaceRange } from "@scenurgy/asset-sdk";
import { parseLocalId } from "@scenurgy/contracts";
import type { Level } from "@scenurgy/asset-sdk/skinned-mesh";
import { inflate } from "./inflate";
import { layout } from "./layout";
import { pieces } from "./stock";
import { tone } from "./paint";
import type { Controls } from "./parameters";

const sources = [
  () => import("./pins"),
  () => import("./links"),
  () => import("./structure"),
] as const;
const local = (id: string) => parseLocalId(id, "/og-9");
// XYZ, normals, four byte joint IDs, four float32 weights and the NEW UV.
const stride = 52;
/** @param level - Additive stock band, not a complete duplicate model.
 * @param signal - Worker fence. @returns Immutable byte windows; decoded
 * intermediates never share transfer ownership with the Babylon output. */
async function section(level: Level, signal: AbortSignal) {
  const { data, size } = await sources[level]();
  signal.throwIfAborted();
  const view = await inflate(data, size);
  let cursor = 0;
  const records = pieces
    .filter((r) => r[3] === level)
    .map((row) => {
      const offset = cursor;
      cursor += row[4] * stride + row[5] * 2;
      return { row, offset, view };
    });
  if (cursor !== size) throw Error("OG-9 section length mismatch");
  return records;
}
/** @param p - Physical shape and pigment.
 * @param level - 0 retains all 11,754 faces. @param signal - Abort fence.
 * @returns A material batch per paint with stable per-island pick ranges.
 * The semantic owner is not necessarily the only skin joint of a vertex. */
export async function geometry(
  p: Controls,
  level: Level,
  signal: AbortSignal,
): Promise<GeometryBatch[]> {
  const levels = ([2, 1, 0] as const).filter((i) => i >= level);
  const islands = (await Promise.all(levels.map((i) => section(i, signal)))).flat();
  const { at } = layout(p);
  return Array.from(new Set(islands.map(({ row }) => row[2])), (paint) => {
    const rows = islands.filter(({ row }) => row[2] === paint);
    const n = rows.reduce((s, { row }) => s + row[4], 0),
      count = rows.reduce((s, { row }) => s + row[5], 0);
    const positions = new Float32Array(3 * n),
      normals = new Float32Array(3 * n),
      uv = new Float32Array(2 * n),
      colors = new Float32Array(4 * n);
    const joints = new Float32Array(4 * n),
      weights = new Float32Array(4 * n),
      indices = n <= 65535 ? new Uint16Array(count) : new Uint32Array(count);
    const surfaces: SurfaceRange[] = [];
    let first = 0,
      base = 0;
    for (const {
      row: [id, bone, , , vertices, length],
      offset,
      view,
    } of rows) {
      signal.throwIfAborted();
      let code = bone;
      for (const c of id) code = Math.imul(31, code) + c.charCodeAt(0);
      const pigment = 1 - p.contrast * 0.21 * tone(code, bone, p.seed);
      let s = offset;
      for (let k = base; k < base + vertices; k++, s += stride) {
        const x = view.getFloat32(s, true),
          y = view.getFloat32(s + 4, true),
          z = view.getFloat32(s + 8, true);
        positions.set(at([x, y, z]), 3 * k);
        // Normal directions use the inverse transpose of the scaled half turn.
        const a = -view.getFloat32(s + 12, true) / p.width,
          b = view.getFloat32(s + 16, true),
          c = -view.getFloat32(s + 20, true) / p.length;
        const size = Math.hypot(a, b, c);
        normals.set([a / size, b / size, c / size], 3 * k);
        for (let j = 0; j < 4; j++) {
          joints[4 * k + j] = view.getUint8(s + 24 + j);
          weights[4 * k + j] = view.getFloat32(s + 28 + j * 4, true);
        }
        uv[k * 2] = view.getFloat32(s + 44, true);
        uv[k * 2 + 1] = view.getFloat32(s + 48, true);
        const grit =
          p.dust *
          Math.max(0, 1 - y / 0.057) *
          (0.39 + 0.41 * tone(Math.round(x * 750), Math.round(z * 750), p.seed));
        colors.set(
          [pigment * (1 - 0.42 * grit), pigment * (1 - 0.65 * grit), pigment * (1 - grit), 1],
          4 * k,
        );
      }
      surfaces.push({ firstIndex: first, indexCount: length, slot: local(id) });
      for (let j = 0; j < length; j++) indices[first++] = base + view.getUint16(s + j * 2, true);
      base += vertices;
    }
    return {
      id: local(paint),
      positions,
      normals,
      colors,
      indices,
      surfaces,
      skin: { indices: joints, weights, morphs: [] },
      mapping: { kind: "uv0" as const, uv },
    };
  });
}
