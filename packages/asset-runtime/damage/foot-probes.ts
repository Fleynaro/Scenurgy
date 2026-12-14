import type { GalleryMesh } from "@scenurgy/asset-sdk";
import type { Vec3 } from "@scenurgy/contracts";
import { face, type Facet } from "./contact";
import { at } from "./geometry";

// Some providers omit a hidden underside when a wider top rests on a
// narrower foot. The two visible triangle skins then never intersect.
// Recover the load-bearing footprint ONLY from a single, complete convex
// bottom contour. No bounds overlap, distance weld, added draw or collider.
const maxEdges = 64;
type End = { point: Vec3; index: number; next: string };
function contour(draw: GalleryMesh, group: Facet[], low: number, eps: number) {
  const edges = new Map<string, End>();
  for (const f of group) {
    if (f.lo[1] > low + eps) continue;
    if (f.hi[1] <= low + eps) return; // a real underside was authored
    for (let i = 0; i < 3; i++) {
      const a = at(f.p, i),
        b = at(f.p, (i + 1) % 3);
      if (a[1] > low + eps || b[1] > low + eps) continue;
      const from = a.join(",");
      if (edges.has(from) || edges.size >= maxEdges) return;
      edges.set(from, { point: a, index: at(draw.indices, f.offset + i), next: b.join(",") });
    }
  }
  if (edges.size < 3) return;
  const ring: End[] = [];
  let key = edges.keys().next().value;
  if (!key) return;
  const start = key;
  while (edges.size) {
    const edge = edges.get(key);
    if (!edge) return;
    ring.push(edge);
    edges.delete(key);
    key = edge.next;
  }
  if (start !== key) return;
  // A hole, concavity, crossing or disconnected fan isn't a filled plate.
  let sign = 0;
  for (let i = 0; i < ring.length; i++) {
    const a = at(ring, i).point,
      b = at(ring, (i + 1) % ring.length).point;
    for (const { point: p } of ring) {
      const turn = (p[2] - a[2]) * (b[0] - a[0]) - (p[0] - a[0]) * (b[2] - a[2]);
      if (!turn) continue;
      if (sign && Math.sign(turn) !== sign) return;
      sign = Math.sign(turn);
    }
  }
  if (!sign) return;
  return ring;
}

/** @param stock - Real finite stock, grouped by provider's surface.
 * @param draws - Its original indexed streams. @param eps - Drawing tolerance.
 * @param add - Charge each contact probe against the same local budget.
 * Virtual faces are never projected. They may contact an actual horizontal
 * ledge of their own assembly, never substitute for a deck or a real foot. */
export function footProbes(
  stock: ReadonlyMap<string, Facet[]>,
  draws: readonly GalleryMesh[],
  eps: number,
  add: (f: Facet) => void,
) {
  for (const [part, group] of stock) {
    if (!group.length) continue;
    const draw = at(group, 0).draw;
    let low = Infinity;
    for (const f of group) low = Math.min(low, f.lo[1]);
    if (group.some((f) => f.draw !== draw)) continue;
    const mesh = at(draws, draw);
    const loop = contour(mesh, group, low, eps);
    if (!loop) continue;
    const indices = new Uint32Array(3 * (loop.length - 2));
    for (let i = 2; i < loop.length; i++)
      indices.set([at(loop, 0).index, at(loop, i - 1).index, at(loop, i).index], 3 * (i - 2));
    const probe = { ...mesh, indices };
    for (let i = 0; i < indices.length; i += 3) {
      const f = face(probe, -1, i, part);
      if (f) add(f);
    }
  }
}
