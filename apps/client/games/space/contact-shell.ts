import type { GalleryMesh } from "@scenurgy/asset-sdk";
import type { Vec3 } from "@scenurgy/contracts";

/** Immutable transferable launch geometry, in metres relative to the physics pivot. */
export interface ContactShell {
  /** Nine floats per triangle. */
  readonly triangles: Float32Array;
  /** Preorder AABBs: min xyz, max xyz, subtree escape offset, leaf range [lo,hi). */
  readonly nodes: Float32Array;
}

export const nodeWidth = 9;
const leafSize = 8;
const maxTriangles = 65_536;

/** @param buffer - Builder-owned packed data. @param index - Local offset.
 * @returns A scalar. A truncated escape pointer must never make traversal loop. */
export function slot(buffer: Float32Array | Uint32Array, index: number): number {
  const value = buffer[index];
  if (value === undefined) throw RangeError("Truncated hull hierarchy");
  return value;
}

const axes = [0, 1, 2] as const;

/** Spread ten clamped bits along one of the three axis lanes in a Morton key. */
function spread(x: number) {
  let i = Math.min(1023, Math.max(0, Math.floor(x * 1024)));
  i = (i | (i << 16)) & 0x030000ff;
  i = (i | (i << 8)) & 0x0300f00f;
  i = (i | (i << 4)) & 0x030c30c3;
  return (i | (i << 2)) & 0x09249249;
}

/** @param meshes - Native indexed Far drawing. Never fill a tapered tip or bay.
 * @param pivot - Measured body centre. @param half - Scales the centroid sort.
 * @returns A bounded hierarchy once per stock drawing; no material or actor copies. */
export function buildContactShell(
  meshes: readonly Pick<GalleryMesh, "indices" | "positions" | "background">[],
  pivot: Vec3,
  half: Vec3,
): ContactShell {
  let count = 0;
  for (const mesh of meshes) {
    if (mesh.background) continue;
    if (mesh.indices.length % 3) throw RangeError("Malformed hull indices");
    count += mesh.indices.length / 3;
  }
  if (!count || count > maxTriangles) throw RangeError("Invalid hull triangle count");
  const xyz = new Float32Array(9 * count);
  const keys = new Uint32Array(count);
  const order = new Uint32Array(count);
  let next = 0;
  for (const mesh of meshes) {
    if (mesh.background) continue;
    for (const index of mesh.indices)
      for (const k of axes) {
        const value = slot(mesh.positions, 3 * index + k);
        if (!Number.isFinite(value)) throw RangeError("Invalid hull vertex");
        xyz[next++] = value - pivot[k];
      }
  }
  for (let i = 0; i < count; i++) {
    order[i] = i;
    let key = 0;
    for (const k of axes) {
      const j = 9 * i + k;
      const sum = slot(xyz, j) + slot(xyz, j + 3) + slot(xyz, j + 6);
      key |= spread(0.5 + sum / (6 * half[k])) << k;
    }
    keys[i] = key;
  }
  order.sort((a, b) => slot(keys, a) - slot(keys, b));
  const triangles = new Float32Array(xyz.length);
  for (let i = 0; i < count; i++) {
    const j = 9 * slot(order, i);
    for (let k = 0; k < 9; k++) triangles[i * 9 + k] = slot(xyz, j + k);
  }
  const leaves = Math.ceil(count / leafSize);
  const nodes = new Float32Array(nodeWidth * (2 * leaves - 1));
  let head = 0;
  // Preorder permits stackless traversal. Indices are exactly representable
  // in Float32 even at the cap. Ordering changes cost, never contact.
  function pack(left: number, right: number): number {
    const at = head;
    head += nodeWidth;
    if (right - left === 1) {
      const lo = left * leafSize;
      const hi = Math.min(right * leafSize, count);
      nodes[at + 7] = lo;
      nodes[at + 8] = hi;
      for (const k of axes) {
        let low = Infinity;
        let high = -Infinity;
        for (let j = lo * 9 + k; j < hi * 9; j += 3) {
          const value = slot(triangles, j);
          low = Math.min(low, value);
          high = Math.max(high, value);
        }
        nodes[at + k] = low;
        nodes[at + 3 + k] = high;
      }
    } else {
      const mid = (left + right) >>> 1;
      const a = pack(left, mid);
      const b = pack(mid, right);
      for (const k of axes) {
        nodes[at + k] = Math.min(slot(nodes, a + k), slot(nodes, b + k));
        nodes[at + 3 + k] = Math.max(slot(nodes, a + 3 + k), slot(nodes, b + 3 + k));
      }
    }
    nodes[at + 6] = head;
    return at;
  }
  pack(0, leaves);
  return { nodes, triangles };
}
