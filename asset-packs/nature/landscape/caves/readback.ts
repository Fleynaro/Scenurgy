import type { TerrainCave } from "./builder";
import { caveParts } from "./stone";
import { caveVersion, inMouth } from "./survey";

/** Readback accepts the original worker or independently decoded terrain geometry. */
interface IndexedBank {
  /** Original, uncut XYZ in local metres. */ readonly positions: Float32Array;
  /** Initial uncropped triangle indices. */ readonly indices: Uint16Array | Uint32Array;
}
const record = (x: unknown): x is Record<string, unknown> =>
  x !== null && typeof x === "object" && !Array.isArray(x);

/** Reject unknown/detached worker results before using the claimed count to allocate.
 * @param p - Untrusted wire object. @returns True only for a bounded shape with known slot partition. */
function bounded(p: unknown): p is TerrainCave {
  if (
    !record(p) ||
    p.version !== caveVersion ||
    !record(p.site) ||
    !record(p.geometry) ||
    !(p.removed instanceof Uint16Array)
  )
    return false;
  const { x, z, dx, dz, top, floor, seed } = p.site;
  if (
    typeof x !== "number" ||
    typeof z !== "number" ||
    typeof dx !== "number" ||
    typeof dz !== "number" ||
    ![x, z, dx, dz, seed].every(Number.isSafeInteger) ||
    Math.abs(dx) + Math.abs(dz) !== 1 ||
    x % 8 !== 0 ||
    z % 8 !== 0 ||
    Math.min(x, z, x + 40 * dx, z + 40 * dz) < 8 ||
    Math.max(x, z, x + 40 * dx, z + 40 * dz) > 56 ||
    typeof top !== "number" ||
    typeof floor !== "number" ||
    !Number.isFinite(top + floor) ||
    top - floor < 0.49 ||
    top - floor > 5.201
  )
    return false;
  const { id, mapping, positions, normals, colors, indices, surfaces } = p.geometry;
  if (
    id !== "excavation" ||
    !record(mapping) ||
    mapping.kind !== "triplanar" ||
    mapping.metresPerUnit !== 1 ||
    !(positions instanceof Float32Array) ||
    !(normals instanceof Float32Array) ||
    !(colors instanceof Float32Array) ||
    !(indices instanceof Uint16Array) ||
    !Array.isArray(surfaces) ||
    surfaces.length !== caveParts.length ||
    p.removed.length > 128 ||
    !positions.length ||
    positions.length % 3 !== 0 ||
    positions.length > 3 * 1024 ||
    normals.length !== positions.length ||
    colors.length !== (positions.length / 3) * 4 ||
    !indices.length ||
    indices.length % 3 !== 0 ||
    indices.length > 3 * 1536 ||
    ![positions, normals, colors, indices, p.removed].every(
      (a) => a.buffer instanceof ArrayBuffer && a.byteLength === a.buffer.byteLength,
    )
  )
    return false;
  let cursor = 0;
  for (let i = 0; i < caveParts.length; i++) {
    const slot: unknown = surfaces[i];
    if (
      !record(slot) ||
      slot.slot !== caveParts[i] ||
      slot.firstIndex !== cursor ||
      typeof slot.indexCount !== "number" ||
      !Number.isInteger(slot.indexCount) ||
      slot.indexCount < 3 ||
      slot.indexCount % 3 !== 0
    )
      return false;
    cursor += slot.indexCount;
  }
  if (
    cursor !== indices.length ||
    !colors.every((v, i) => (i % 4 === 3 ? v === 1 : v >= 0 && v <= 1))
  )
    return false;
  for (let i = 0; i < positions.length; i += 3) {
    const a = Number(positions[i]),
      b = Number(positions[i + 1]),
      c = Number(positions[i + 2]);
    const u = (a - x) * dz - (c - z) * dx,
      v = (a - x) * dx + (c - z) * dz;
    const length = Math.hypot(Number(normals[i]), Number(normals[i + 1]), Number(normals[i + 2]));
    if (
      !Number.isFinite(a + b + c + length) ||
      Math.abs(b) > 4000 ||
      Math.abs(u) > 8 ||
      v < 0 ||
      v > 40 ||
      Math.abs(length - 1) > 0.001
    )
      return false;
  }
  return true;
}

/** Independently recover the signed boundary of the removed patch. The new material must
 * have *exactly* that boundary, with a second, opposite use for every internal edge.
 * Position welding allows intended normal and semantic breaks without hiding any gap.
 * @param value - Untrusted cave wire result. @param bank - Independently admitted original geometry.
 * @param detail - Interior subdivisions. @returns Tight replacement bank indices and validated patch.
 * This is geometric transport evidence, never permission to modify a committed site. */
export function readTerrainCave(value: unknown, bank: IndexedBank, detail: 8 | 16 | 32) {
  if (!bounded(value) || value.removed.length !== 2 * (detail / 4) ** 2)
    throw Error("Invalid cave geometry or budget");
  const { site, geometry, removed } = value;
  const original = bank.indices,
    kept = new Uint16Array(original.length - 3 * removed.length);
  const edges = new Map<string, number>();
  /** @param p - Indexed positions. @param i - Vertex ID. @returns Exact Float32-visible point key. */
  const key = (p: Float32Array, i: number) => [p[3 * i], p[3 * i + 1], p[3 * i + 2]].join(",");
  /** @param a - Edge start. @param b - Edge end. Opposite uses cancel, duplicate directions fail. */
  const edge = (a: string, b: string) => {
    const forward = a + "/" + b,
      back = b + "/" + a;
    if (a === b || edges.has(forward)) throw Error("Cave edge overlaps or degenerates");
    edges.set(forward, 1);
    if (edges.has(back)) {
      edges.set(forward, 0);
      edges.set(back, 0);
    }
  };
  let next = 0,
    retired = 0;
  for (let i = 0; i < original.length; i += 3) {
    const a = Number(original[i]),
      b = Number(original[i + 1]),
      c = Number(original[i + 2]);
    const inside = [a, b, c].every((k) =>
      inMouth(site, Number(bank.positions[3 * k]), Number(bank.positions[3 * k + 2])),
    );
    if (!inside) {
      kept[next++] = a;
      kept[next++] = b;
      kept[next++] = c;
      continue;
    }
    if (removed[retired++] !== i / 3) throw Error("Cave cut does not match the bank");
    // Reverse the retired triangle. Its interior edges already cancel each
    // other; its rim must cancel the collar's original orientation.
    const pa = key(bank.positions, a),
      pb = key(bank.positions, b),
      pc = key(bank.positions, c);
    edge(pa, pc);
    edge(pc, pb);
    edge(pb, pa);
  }
  if (next !== kept.length || retired !== removed.length) throw Error("Incomplete cave cut");
  // Retired internal diagonals are not live constraints on the new approach mesh.
  for (const [k, v] of edges) if (!v) edges.delete(k);
  const { positions: p, indices: ix } = geometry;
  const ids = Array.from({ length: p.length / 3 }, (_, i) => key(p, i));
  const used = new Set<number>();
  for (let i = 0; i < ix.length; i += 3) {
    const ia = Number(ix[i]),
      ib = Number(ix[i + 1]),
      ic = Number(ix[i + 2]);
    const a = ids[ia],
      b = ids[ib],
      c = ids[ic];
    if (!a || !b || !c) throw Error("Cave index out of range");
    used.add(ia);
    used.add(ib);
    used.add(ic);
    edge(a, b);
    edge(b, c);
    edge(c, a);
  }
  if (used.size !== ids.length || Array.from(edges.values()).some(Boolean))
    throw Error("Open cave boundary");
  return { indices: kept, cave: value };
}
