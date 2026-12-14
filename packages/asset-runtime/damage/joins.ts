import type { Vec3 } from "@scenurgy/contracts";
import { at } from "./geometry";
import { touches, distanceToFace, type Facet, type Box } from "./contact";

interface Node extends Box {
  readonly children?: readonly [Node, Node];
  readonly start: number;
  readonly end: number;
  readonly firstId: number;
}

/** @param a - Narrow-phase bounds. @param b - Local query.
 * @param eps - Maximum drawing gap. @returns Conservative broad-phase result. */
export function overlap(a: Box, b: Box, eps: number) {
  const { lo: L, hi: H } = a;
  const { lo, hi } = b;
  return !(
    L[0] > hi[0] + eps ||
    H[0] < lo[0] - eps ||
    L[1] > hi[1] + eps ||
    H[1] < lo[1] - eps ||
    L[2] > hi[2] + eps ||
    H[2] < lo[2] - eps
  );
}
function distance(a: Box, p: Vec3) {
  let total = 0;
  for (const k of [0, 1, 2] as const) {
    const d = Math.max(a.lo[k] - p[k], 0, p[k] - a.hi[k]);
    total += d * d;
  }
  return total;
}

/** @param faces - Structural surfaces. @param ids - Mutable local permutation.
 * @returns A temporary bounds tree, never an all-pairs edge matrix. Used
 * only in the worker at a cut, not on presentation frames. */
export function boundsTree(faces: readonly (Box & { center: Vec3 })[], ids: Int32Array) {
  function build(start: number, end: number): Node {
    let x = Infinity,
      y = x,
      z = x,
      X = -x,
      Y = X,
      Z = X,
      firstId = Infinity;
    for (let i = start; i < end; i++) {
      const id = at(ids, i),
        f = at(faces, id);
      firstId = Math.min(firstId, id);
      x = Math.min(x, f.lo[0]);
      y = Math.min(y, f.lo[1]);
      z = Math.min(z, f.lo[2]);
      X = Math.max(X, f.hi[0]);
      Y = Math.max(Y, f.hi[1]);
      Z = Math.max(Z, f.hi[2]);
    }
    const node: Node = { lo: [x, y, z], hi: [X, Y, Z], start, end, firstId };
    if (end - start <= 8) return node;
    const axis = X - x >= Math.max(Y - y, Z - z) ? 0 : Y - y >= Z - z ? 1 : 2;
    ids.subarray(start, end).sort((a, b) => at(faces, a).center[axis] - at(faces, b).center[axis]);
    const mid = (start + end) >>> 1;
    return { ...node, children: [build(start, mid), build(mid, end)] };
  }
  const root = build(0, ids.length);
  let remaining = 12000000;
  /** @param query - Conservative local bounds.
   * @param eps - Maximum contact gap.
   * @param f - Candidate visitor; tree order remains unchanged for eligible faces.
   * @param before - Exclusive ID prefix, or Infinity for an unrestricted query.
   * @param node - Active subtree. Join sweeps only ever revisit prior faces. */
  function visit(query: Box, eps: number, f: (i: number) => void, before = Infinity, node = root) {
    // Skipping descendants that cannot pass the downstream ID filter
    // preserves candidate ordering and removes these rejected pairs from
    // the inspection budget without changing bounds or tolerances.
    if (node.firstId >= before || !overlap(query, node, eps)) return;
    if (node.children) {
      visit(query, eps, f, before, node.children[0]);
      visit(query, eps, f, before, node.children[1]);
      return;
    }
    for (let i = node.start; i < node.end; i++) {
      const id = at(ids, i);
      if (id >= before) continue;
      if (--remaining < 0) throw new RangeError("Fracture connectivity budget exceeded");
      if (overlap(query, at(faces, id), eps)) f(id);
    }
  }
  return {
    root,
    visit,
    charge: () => {
      if (--remaining < 0) throw new RangeError("Fracture attachment budget exceeded");
    },
  };
}

/** @param faces - Actual geometry for nearest-surface queries.
 * @param ids - Local permutation. @returns Shared bounds and distance queries. */
export function tree(faces: Facet[], ids: Int32Array) {
  const { root, visit, charge } = boundsTree(faces, ids);
  function nearest(p: Vec3, maxSquared: number) {
    let closest = -1,
      best = maxSquared;
    function search(node: Node) {
      if (distance(node, p) >= best) return;
      if (node.children) {
        const [a, b] = node.children;
        if (distance(a, p) < distance(b, p)) {
          search(a);
          search(b);
        } else {
          search(b);
          search(a);
        }
        return;
      }
      for (let i = node.start; i < node.end; i++) {
        charge();
        const id = at(ids, i),
          f = at(faces, id);
        if (distance(f, p) >= best) continue;
        const d = distanceToFace(f, p);
        if (d < best) {
          best = d;
          closest = id;
        }
      }
    }
    search(root);
    return { closest, best };
  }
  return { visit, nearest };
}

/** @param faces - Surviving carriers followed by original cut faces.
 * @param live - First historical witness. @param eps - Weld tolerance.
 * @param joined - Optional narrower test for passive connections.
 * @returns Component labels before and after the edit. Second pass puts
 * back only the contact polygons, so unrelated loose details do not
 * spontaneously detach when the user edits a distant panel. */
export function label(faces: Facet[], live: number, eps: number, joined?: typeof touches) {
  const parent = Int32Array.from({ length: faces.length }, (_, i) => i);
  const bounds = boundsTree(faces, parent.slice());
  function find(i: number): number {
    while (at(parent, i) !== i) {
      parent[i] = at(parent, at(parent, i));
      i = at(parent, i);
    }
    return i;
  }
  function join(a: number) {
    const f = at(faces, a);
    bounds.visit(
      f,
      eps,
      (b) => {
        const x = find(a),
          y = find(b);
        if (x === y) return;
        const other = at(faces, b);
        if (joined ? joined(f, other, eps) : touches(f, other, eps))
          parent[Math.max(x, y)] = Math.min(x, y);
      },
      a,
    );
  }
  for (let i = 0; i < live; i++) join(i);
  const after = Int32Array.from({ length: live }, (_, i) => find(i));
  for (let i = live; i < faces.length; i++) join(i);
  const box: Box = { lo: bounds.root.lo, hi: bounds.root.hi };
  return { box, after, before: Int32Array.from({ length: faces.length }, (_, i) => find(i)) };
}
