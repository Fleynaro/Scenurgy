/** Theatre-only presentation LODs, no world or physics changes.
 * Join only for the cost graph; hard shading splits stay in the output.
 * Costs are measured against source tangent planes, not bounding boxes.
 * Endpoints always come from the supplied shape and contractions only
 * occur along its edges. Disconnected rods never snap to another rod. */
import type { GalleryMesh } from "@scenurgy/asset-sdk";
function item<T>(array: ArrayLike<T>, index: number): T {
  const value = array[index];
  if (value === undefined) throw Error("Missing simplification corner");
  return value;
}
type Geo = Required<Pick<GalleryMesh, "positions" | "normals" | "indices">>;
type Vec = [number, number, number];
type Edge = { a: number; b: number; count: number; normal: Vec };
type Face = { v: Vec; i: Vec; n: Vec };
type Node = { x: Vec; quad: Float64Array; faces: number[]; hold: boolean };
const sub = (a: Vec, b: Vec): Vec => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const dot = (a: Vec, b: Vec) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a: Vec, b: Vec): Vec => [
  a[1] * b[2] - a[2] * b[1],
  a[2] * b[0] - a[0] * b[2],
  a[0] * b[1] - a[1] * b[0],
];
function unit(v: Vec): Vec {
  const n = Math.sqrt(dot(v, v)) || 1;
  return [v[0] / n, v[1] / n, v[2] / n];
}
function plane(node: Node, n: Vec, w: number) {
  const [x, y, z] = n,
    d = -dot(n, node.x);
  const q = node.quad,
    terms = [x * x, x * y, x * z, x * d, y * y, y * z, y * d, z * z, z * d, d * d];
  for (let i = 0; i < 10; i++) q[i] = item(q, i) + w * item(terms, i);
}
function error(node: Node, [x, y, z]: Vec) {
  const q = node.quad;
  return Math.max(
    0,
    item(q, 0) * x * x +
      item(q, 4) * y * y +
      item(q, 7) * z * z +
      item(q, 9) +
      2 *
        (x * (item(q, 1) * y + item(q, 2) * z + item(q, 3)) +
          y * (item(q, 5) * z + item(q, 6)) +
          z * item(q, 8)),
  );
}
export function simplify(g: Geo, goal: number) {
  if (goal * 3 >= g.indices.length) return g;
  const byPosition = new Map<string, number>();
  const nodes: Node[] = [];
  const owner = new Uint32Array(g.positions.length / 3);
  for (let i = 0; i < owner.length; i++) {
    const at: Vec = [
      item(g.positions, 3 * i),
      item(g.positions, 3 * i + 1),
      item(g.positions, 3 * i + 2),
    ];
    const key = at.map((x) => Math.round(x * 1e4)).join("/");
    let idx = byPosition.get(key);
    if (idx === undefined) {
      idx = nodes.length;
      nodes.push({ x: at, quad: new Float64Array(10), faces: [], hold: false });
      byPosition.set(key, idx);
    }
    owner[i] = idx;
  }
  // Protect the six extrema and the eight oblique corners of every
  // independently shaded section, regardless of its local triangle budget.
  for (let x = -1; x <= 1; x++)
    for (let y = -1; y <= 1; y++)
      for (let z = -1; z <= 1; z++) {
        if (![1, 3].includes(x * x + y * y + z * z)) continue;
        const dir: Vec = [x, y, z];
        let best = item(nodes, 0);
        for (const node of nodes) if (dot(node.x, dir) > dot(best.x, dir)) best = node;
        best.hold = true;
      }
  const normal = ([a, b, c]: Vec) =>
    cross(sub(item(nodes, b).x, item(nodes, a).x), sub(item(nodes, c).x, item(nodes, a).x));
  let faces: Face[] = [];
  for (let j = 0; j < g.indices.length; j += 3) {
    const i: Vec = [item(g.indices, j), item(g.indices, j + 1), item(g.indices, j + 2)];
    const v = i.map((k) => item(owner, k)) as Vec;
    const raw = normal(v),
      area = Math.sqrt(dot(raw, raw));
    if (area <= 1e-8) continue;
    const n = unit(raw);
    faces.push({ v, i, n });
    for (const id of v) plane(item(nodes, id), n, Math.sqrt(area));
  }
  // A locked point alone can still disappear: collapsing either of its
  // neighbours may delete the last incident face. Protect one genuine
  // source triangle per extremum, chosen by area to avoid needle shards.
  // Do not create floating substitute geometry to fake the bounding box.
  const support = new Map<number, { corners: Vec; area: number }>();
  for (const face of faces) {
    const raw = normal(face.v),
      area = dot(raw, raw);
    for (const id of face.v)
      if (item(nodes, id).hold && area > (support.get(id)?.area ?? 0))
        support.set(id, { corners: face.v, area });
  }
  for (const { corners } of support.values()) for (const id of corners) item(nodes, id).hold = true;
  // Collapse independent local fans in the same pass. Re-evaluate
  // costs and reject winding inversions before touching a new fan.
  for (let round = 0; round < 32 && faces.length > goal; round++) {
    const edges = new Map<number, Edge>();
    for (const node of nodes) node.faces.length = 0;
    for (let index = 0; index < faces.length; index++) {
      const { v, n } = item(faces, index);
      for (let k = 0; k < 3; k++) {
        const u = item(v, k),
          w = item(v, (k + 1) % 3);
        item(nodes, u).faces.push(index);
        const a = Math.min(u, w),
          b = Math.max(u, w),
          key = a * nodes.length + b;
        let edge = edges.get(key);
        if (!edge) {
          edge = { a, b, count: 0, normal: n };
          edges.set(key, edge);
        }
        edge.count++;
      }
    }
    const costs: { a: number; b: number; cost: number }[] = [];
    for (const { a, b, count, normal: n } of edges.values()) {
      const left = item(nodes, a),
        right = item(nodes, b),
        d = sub(left.x, right.x);
      if (round === 0 && count === 1) {
        const edgePlane = unit(cross(n, d));
        plane(left, edgePlane, 4);
        plane(right, edgePlane, 4);
      }
      const lengthPenalty = 0.001 * dot(d, d);
      if (!left.hold) costs.push({ a, b, cost: error(left, right.x) + lengthPenalty });
      if (!right.hold) costs.push({ a: b, b: a, cost: error(right, left.x) + lengthPenalty });
    }
    costs.sort((a, b) => a.cost - b.cost);
    const locked = new Uint8Array(nodes.length),
      target = new Map<number, number>();
    let remaining = faces.length;
    for (const { a, b } of costs) {
      if (remaining <= goal) break;
      if (locked[a] || locked[b]) continue;
      const left = item(nodes, a),
        right = item(nodes, b);
      let lost = 0,
        valid = true;
      for (const k of left.faces) {
        const f = item(faces, k);
        if (f.v.includes(b)) {
          lost++;
          continue;
        }
        const next = normal(f.v.map((i) => (i === a ? b : i)) as Vec);
        if (dot(next, next) < 1e-15 || dot(unit(next), f.n) < 0.18) {
          valid = false;
          break;
        }
      }
      if (!valid || !lost) continue;
      for (const fan of [left, right])
        for (const k of fan.faces) for (const i of item(faces, k).v) locked[i] = 1;
      target.set(a, b);
      remaining -= lost;
      for (let i = 0; i < 10; i++) right.quad[i] = item(right.quad, i) + item(left.quad, i);
    }
    if (!target.size) break;
    const next: Face[] = [],
      seen = new Set<number>(),
      base = nodes.length;
    for (const face of faces) {
      const v = face.v.map((i) => target.get(i) ?? i) as Vec;
      const [a, b, c] = v;
      if (a === b || a === c || b === c) continue;
      const low = Math.min(a, b, c),
        high = Math.max(a, b, c);
      const key = (low * base + (a + b + c - low - high)) * base + high;
      if (seen.has(key)) continue;
      seen.add(key);
      next.push({ v, n: unit(normal(v)), i: face.i });
    }
    faces = next;
  }
  if (!faces.length) throw Error("LOD lost entire named group");
  // Authored normal seams survive as distinct vertices. Preserve smoothly
  // shaded areas by averaging only normals in a common direction bucket.
  const p: number[] = [],
    n: number[] = [],
    indices: number[] = [],
    keys = new Map<string, number>();
  for (const face of faces)
    for (let k = 0; k < 3; k++) {
      const id = item(face.v, k),
        j = 3 * item(face.i, k);
      const sn: Vec = [item(g.normals, j), item(g.normals, j + 1), item(g.normals, j + 2)];
      const key = id + ":" + sn.map((c) => Math.round(c * 2)).join("/");
      let i = keys.get(key);
      if (i === undefined) {
        i = p.length / 3;
        keys.set(key, i);
        p.push(...item(nodes, id).x);
        n.push(0, 0, 0);
      }
      indices.push(i);
      for (let q = 0; q < 3; q++) n[3 * i + q] = item(n, 3 * i + q) + item(sn, q);
    }
  for (let i = 0; i < n.length; i += 3) {
    const v = unit([item(n, i), item(n, i + 1), item(n, i + 2)]);
    n[i] = v[0];
    n[i + 1] = v[1];
    n[i + 2] = v[2];
  }
  return {
    positions: Float32Array.from(p),
    normals: Float32Array.from(n),
    indices: Uint16Array.from(indices),
  };
}
