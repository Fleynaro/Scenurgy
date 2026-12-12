import { siteSurfaceBehavior, type Cell, type SiteGeometry } from "@scenurgy/settlement-pack";
import {
  frontierSide as side,
  tributaryBanks,
  type SiteFrontier,
} from "@scenurgy/settlement-pack/frontier";
import type { SiteContactSource } from "./physical-surfaces";

type Footprint = NonNullable<ReturnType<typeof tributaryBanks>>;
// The densest 8x8 patch has six cuts per axis, two triangles per
// sub-quad and at most two dry facets after clipping against water.
// Allow separate stock in the overall cap; all remaps still fit U16.
const maxBank = side * side * 6 * 6 * 2 * 2,
  maxFaces = 16384;
const maxBytes = 1536 * 1024;
const bodyCharge = 4096; // reservation per live shape/body, not a heap measurement

/** @param p - Packed anonymous solid carrying the actual render indices.
 * @param banks - Exact signed stations to protect. @param pitch - Station spacing.
 * @param geometry - Near draw read back into p.
 * @returns A one-to-one assignment of all anonymous contact triangles.
 * Zero preserves ordinary stock. Positive labels separate shared-edge
 * neighbours: cooking a near-planar pair as one native quad can extend
 * the first triangle's plane to its partner's noncoplanar fourth corner.
 */
function colours(p: SiteContactSource, banks: Footprint, pitch: number, geometry: SiteGeometry) {
  const n = p.indices.length / 3,
    labels = new Uint8Array(n);
  const edges = new Map<number, number>(),
    vertices = new Map<string, number>();
  const stride = maxFaces * 3;
  const corner = (i: number) => Math.fround((i + 0.5 - side / 2) * pitch);
  const coordinate = (v: number) => v / pitch + side / 2 - 0.5;
  const found = new Set<number>();
  let marked = 0;
  const xyz = (i: number) => {
    const x = Number(p.positions[i]),
      y = Number(p.positions[i + 1]),
      z = Number(p.positions[i + 2]);
    const u = Math.round(coordinate(x)),
      v = Math.round(coordinate(z));
    if (u >= 0 && u <= side && v >= 0 && v <= side && x === corner(u) && z === corner(v)) {
      const id = v * (side + 1) + u,
        height = banks.dry.get(id);
      if (height !== undefined) {
        if (height !== y) throw Error("Displaced bank corner");
        found.add(id);
      }
    }
    // The stock duplicates vertices for different normals/materials.
    // A source index is not a geometric position and cannot key an edge.
    const key = [x, y, z].join(":");
    let id = vertices.get(key);
    if (id === undefined) {
      id = vertices.size;
      vertices.set(key, id);
    }
    return id;
  };
  // Preserve direction separately from the canonical pair key. A
  // second face on an interior edge must use it in reverse; two same-way
  // incidences are a duplicate/overlap, not merely a colouring conflict.
  const edge = (a: number, b: number) => (a < b ? a * stride + b : -(b * stride + a));
  const index = (i: number) => 3 * Number(p.indices[i]);
  function classify(i: number) {
    const a = index(i),
      b = index(i + 1),
      c = index(i + 2),
      v = p.positions;
    const ax = Number(v[a]),
      az = Number(v[a + 2]),
      bx = Number(v[b]),
      bz = Number(v[b + 2]),
      cx = Number(v[c]),
      cz = Number(v[c + 2]);
    // The hydraulic shear vanishes at all four sides, so even an
    // irregular clipped bank facet lies inside one station quad.
    const x = Math.floor(coordinate((ax + bx + cx) / 3)),
      z = Math.floor(coordinate((az + bz + cz) / 3));
    if (
      x < 0 ||
      z < 0 ||
      x >= side ||
      z >= side ||
      Math.min(ax, bx, cx) < corner(x) ||
      Math.max(ax, bx, cx) > corner(x + 1) ||
      Math.min(az, bz, cz) < corner(z) ||
      Math.max(az, bz, cz) > corner(z + 1)
    )
      throw Error("Unproven bank boundary");
    if (!banks.quads[z * side + x]) return;
    if (++marked > maxBank || !((bz - az) * (cx - ax) > (bx - ax) * (cz - az)))
      throw Error("Broken bank projection");
    const u = xyz(a),
      w = xyz(b),
      t = xyz(c);
    const incident = [edge(u, w), edge(w, t), edge(t, u)];
    let blocked = 0;
    for (const k of incident) {
      const prior = edges.get(Math.abs(k));
      if (prior === undefined) continue;
      if (prior === 0) throw Error("Non-manifold bank");
      if (Math.sign(k) === Math.sign(prior)) throw Error("Overlapping bank edge");
      blocked |= 1 << Math.abs(prior);
    }
    // At most one previous neighbour across each of three sides.
    // Greedy in original face order therefore needs at most four bakes.
    let group = 1;
    while (blocked & (1 << group)) group++;
    if (group > 4) throw Error("Unbounded bank contact");
    labels[i / 3] = group;
    for (const k of incident) {
      const key = Math.abs(k);
      edges.set(key, edges.has(key) ? 0 : Math.sign(k) * group);
    }
  }
  // Re-open the original nominated ranges; never trust a worker-supplied
  // bucket index. Require exact parity before any new shape is allocated.
  let cursor = 0;
  for (const batch of geometry.batches)
    for (const part of batch.parts) {
      if (!siteSurfaceBehavior(batch.material, part.part).solid) continue;
      if (part.owner !== null) throw Error("Foreign spring owner");
      const earth = batch.material === "earth" && (part.part === "ground" || part.part === "bank");
      for (let f = part.firstFace; f < part.firstFace + part.faceCount; f++) {
        for (let k = 0; k < 3; k++) {
          const from = 3 * Number(batch.indices[3 * f + k]),
            to = index(cursor + k);
          for (let d = 0; d < 3; d++) {
            const value = batch.positions[from + d];
            if (value === undefined || !Number.isFinite(value) || value !== p.positions[to + d])
              throw Error("Mismatched bank source");
          }
        }
        if (earth) classify(cursor);
        cursor += 3;
      }
    }
  if (cursor !== p.indices.length || found.size !== banks.dry.size)
    throw Error("Incomplete bank coverage");
  return labels;
}

/**
 * Authorize a small number of edge-disjoint bakes, never a different
 * mesh or owner. There is no such policy on legacy, retained or remote
 * untargeted stock. Reserve the old packed input, remapped buffers and
 * shape allowance before even the first native cook.
 * @param field - Issued signed spring. @param cell - Exact page.
 * @param geometry - Complete near receipt. @param sources - Measured contacts.
 * @param allowance - Remaining client lease. @returns Absent only if untouched.
 */
export function separateBanks(
  field: SiteFrontier,
  cell: Cell,
  geometry: SiteGeometry,
  sources: readonly SiteContactSource[],
  allowance?: number,
) {
  const banks = tributaryBanks(field, cell);
  if (!banks) return;
  const p = sources[0];
  if (
    geometry.detail !== "near" ||
    !p ||
    p.owner !== null ||
    sources.length !== 1 ||
    !p.indices.length ||
    p.indices.length % 3 ||
    p.positions.length % 3 ||
    p.indices.length > 3 * maxFaces ||
    p.positions.length > 9 * maxFaces
  )
    throw Error("Unbounded spring source");
  const labels = colours(p, banks, field.plan.cellSize, geometry);
  const groups = Array.from({ length: 5 }, () => ({ count: 0, offset: new Map<number, number>() }));
  const group = (i: number) => {
    const g = groups[Number(labels[i])];
    if (!g) throw Error("Lost bank group");
    return g;
  };
  // Charge every repeated vertex, including on a seam between groups.
  for (let f = 0; f < labels.length; f++) {
    const g = group(f);
    g.count += 3;
    for (let k = 0; k < 3; k++) {
      const i = Number(p.indices[f * 3 + k]);
      if (!g.offset.has(i)) g.offset.set(i, g.offset.size);
    }
  }
  const parties = groups.filter((g) => g.count);
  const count = parties.reduce((s, g) => s + g.offset.size, 0);
  const reserve = p.positions.byteLength + p.indices.byteLength + parties.length * bodyCharge;
  const charge = reserve + count * 12 + p.indices.length * 2;
  const limit = allowance ?? maxBytes;
  if (!Number.isSafeInteger(limit) || charge > Math.min(limit, maxBytes) || count > maxFaces * 3)
    throw Error("Spring contact reservation exceeded");
  const contacts: SiteContactSource[] = [];
  for (const g of parties) {
    const positions = new Float32Array(3 * g.offset.size),
      indices = new Uint16Array(g.count);
    for (const [src, dst] of g.offset)
      for (let k = 0; k < 3; k++) positions[3 * dst + k] = Number(p.positions[3 * src + k]);
    let next = 0;
    for (let f = 0; f < labels.length; f++)
      if (group(f) === g) {
        for (let k = 0; k < 3; k++) {
          const i = g.offset.get(Number(p.indices[3 * f + k]));
          if (i === undefined) throw Error("Lost bank vertex");
          indices[next++] = i;
        }
      }
    if (next !== g.count) throw Error("Lost bank face");
    contacts.push({ owner: p.owner, positions, indices });
  }
  return { reserve, contacts, stock: groups[0]?.count ? contacts[0] : undefined };
}
