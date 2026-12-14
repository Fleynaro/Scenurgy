import type { Bounds, Instance, XZ } from "@scenurgy/generation-pack";

type Strip = { start: number; end: number; owner: string };
type Triangle = readonly [XZ, XZ, XZ];
const stock = new Set(["house", "apartment", "building", "commercial", "industrial", "tavern"]);

/** The slab surface names come from the native Buildings construction, not
 * the generator. A balcony, an upper floor, a patio or an empty reservation
 * must never improve the density score. */
function* groundFaces(item: Instance): Generator<Triangle> {
  const c = Math.cos(item.yaw),
    s = Math.sin(item.yaw);
  for (const mesh of item.meshes) {
    function vertex(k: number): XZ {
      const i = Number(mesh.indices[k]) * 3;
      const x = Number(mesh.positions[i]),
        z = Number(mesh.positions[i + 2]);
      if (!Number.isFinite(x + z)) throw Error("Missing floor vertex");
      return { x: item.at.x + x * c + z * s, z: item.at.z + z * c - x * s };
    }
    for (const { part, firstIndex, indexCount } of mesh.surfaces ?? []) {
      if (part !== "base" && !/\.(?:f0|floor0)\.slab$/u.test(part)) continue;
      for (let k = firstIndex; k < firstIndex + indexCount; k += 3) {
        const a = vertex(k),
          b = vertex(k + 1),
          d = vertex(k + 2);
        // One of the two skins. Side walls have zero plan area.
        if ((b.x - a.x) * (d.z - a.z) - (b.z - a.z) * (d.x - a.x) > 1e-8) yield [a, b, d];
      }
    }
  }
}

function section([a, b, c]: Triangle, x: number) {
  let lo = Infinity,
    hi = -Infinity;
  function edge(u: XZ, v: XZ) {
    if (x < Math.min(u.x, v.x) || x > Math.max(u.x, v.x)) return;
    if (u.x === v.x) {
      lo = Math.min(lo, u.z, v.z);
      hi = Math.max(hi, u.z, v.z);
      return;
    }
    const z = u.z + ((v.z - u.z) * (x - u.x)) / (v.x - u.x);
    lo = Math.min(lo, z);
    hi = Math.max(hi, z);
  }
  edge(a, b);
  edge(b, c);
  edge(c, a);
  return { lo, hi };
}

/** Integrate a conservative lower bound. A convex triangle contains every
 * rectangle spanned by the overlap of sections at two adjacent x values.
 * Discard the sliver at either edge; never inflate coverage with a hit at
 * just the strip centre. Merge z intervals across all stock before summing. */
export function survey(instances: readonly Instance[], bounds: Bounds) {
  const width = bounds.max.x - bounds.min.x;
  const n = 2048,
    pitch = width / n; // 6.25 cm at the shipped page size
  const strips = Array.from({ length: n }, (): Strip[] => []);
  const measurements: { id: string; height: number; yaw: number; classId: string }[] = [];
  for (const item of instances) {
    if (!stock.has(item.classId)) continue;
    let visible = false;
    for (const face of groundFaces(item)) {
      const xx = face.map((p) => p.x - bounds.min.x);
      const start = Math.max(0, Math.ceil(Math.min(...xx) / pitch));
      const end = Math.min(n, Math.floor(Math.max(...xx) / pitch));
      if (start >= end) continue;
      let left = section(face, bounds.min.x + start * pitch);
      for (let i = start; i < end; ++i) {
        const right = section(face, bounds.min.x + (i + 1) * pitch);
        const z0 = Math.max(left.lo, right.lo, bounds.min.z);
        const z1 = Math.min(left.hi, right.hi, bounds.max.z);
        if (z0 < z1) {
          strips[i]?.push({ start: z0, end: z1, owner: item.id });
          visible = true;
        }
        left = right;
      }
    }
    if (!visible) continue;
    let top = -Infinity,
      base = Infinity;
    for (const { positions } of item.meshes) {
      for (let k = 1; k < positions.length; k += 3) {
        top = Math.max(top, Number(positions[k]));
        base = Math.min(base, Number(positions[k]));
      }
    }
    measurements.push({ id: item.id, height: top - base, yaw: item.yaw, classId: item.classId });
  }
  let occupied = 0,
    summed = 0;
  for (const row of strips) {
    row.sort((a, b) => a.start - b.start);
    const ends = new Map<string, number>();
    let tail = -Infinity;
    for (const { start, end, owner } of row) {
      const last = ends.get(owner) ?? -Infinity;
      summed += Math.max(0, end - Math.max(start, last)) * pitch;
      occupied += Math.max(0, end - Math.max(start, tail)) * pitch;
      tail = Math.max(end, tail);
      ends.set(owner, Math.max(end, last));
    }
  }
  const heights = measurements.map((v) => v.height).sort((a, b) => a - b);
  return {
    coverage: occupied / (width * (bounds.max.z - bounds.min.z)),
    overlap: summed - occupied,
    medianHeight: heights[Math.floor(heights.length / 2)] ?? 0,
    measurements,
  };
}
