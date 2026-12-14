import type { GeometryBatch, SurfaceRange } from "@scenurgy/asset-sdk";

/** @param g - Transferred stock batch, in real metres.
 * @returns An independent set of geometric witnesses. Winding, component
 * closure and signed volume are tested per slot, not over the grove in sum.
 * An inside-out leaf must fail even when most of the tree is outward. */
function shells(g: GeometryBatch) {
  const { indices: t, positions: p } = g;
  return g.surfaces.map((range) => {
    const edges = new Set<number>(),
      vertices = new Set<number>();
    let volume = 0;
    for (let i = range.firstIndex; i < range.firstIndex + range.indexCount; i += 3) {
      const a = Number(t[i]) * 3,
        b = Number(t[i + 1]) * 3,
        c = Number(t[i + 2]) * 3;
      for (const [u, v] of [
        [a, b],
        [b, c],
        [c, a],
      ] as const) {
        vertices.add(u);
        const forward = u * p.length + v;
        if (edges.has(forward)) throw Error("Duplicate directed edge");
        edges.add(forward);
      }
      const x = (n: number) => Number(p[n]),
        y = (n: number) => Number(p[n + 1]),
        z = (n: number) => Number(p[n + 2]);
      volume +=
        x(a) * (y(b) * z(c) - z(b) * y(c)) +
        y(a) * (z(b) * x(c) - x(b) * z(c)) +
        z(a) * (x(b) * y(c) - y(b) * x(c));
    }
    for (const pair of edges)
      if (!edges.has((pair % p.length) * p.length + Math.floor(pair / p.length)))
        throw Error("Unsealed tree");
    if (!(volume > 0)) throw Error("Inverted or flat tree surface");
    return { range, vertices: [...vertices] };
  });
}

/** @param g - Same stock as the independent closure checks.
 * @returns Height crossings from a vertical or oblique line, farthest to
 * nearest in +Y. The irrational-looking offsets deliberately avoid the
 * shared vertical axis of several caps; no renderer, normals or slots are
 * used to infer whether a point lies inside. */
export function lines(g: GeometryBatch) {
  const { indices: t, positions: p } = g;
  return (x: number, z: number, oblique: boolean, only?: SurfaceRange) => {
    const hits: { y: number; range: SurfaceRange }[] = [];
    for (const range of only ? [only] : g.surfaces) {
      for (let i = range.firstIndex; i < range.firstIndex + range.indexCount; i += 3) {
        const a = Number(t[i]) * 3,
          b = Number(t[i + 1]) * 3,
          c = Number(t[i + 2]) * 3;
        const u = (k: number) => Number(p[k]) + (oblique ? 0.147622 * Number(p[k + 1]) : 0) - x;
        const v = (k: number) => Number(p[k + 2]) - (oblique ? 0.35133 * Number(p[k + 1]) : 0) - z;
        const cross = (i: number, j: number) => v(i) * u(j) - u(i) * v(j);
        const wa = cross(b, c),
          wb = cross(c, a),
          wc = cross(a, b);
        if ((wa > 0 && wb > 0 && wc > 0) || (wa < 0 && wb < 0 && wc < 0)) {
          const y =
            (wa * Number(p[a + 1]) + wb * Number(p[b + 1]) + wc * Number(p[c + 1])) /
            (wa + wb + wc);
          hits.push({ y, range });
        }
      }
    }
    return hits.sort((a, b) => b.y - a.y);
  };
}

/** @param g - One actually requested representation. Every closed lobe
 * after the root must overlap the union connected to the stem so far.
 * A touch or projected silhouette alone is not a witness. */
export function connected(g: GeometryBatch) {
  const p = g.positions,
    ray = lines(g);
  const contains = (k: number, r: SurfaceRange) => {
    const y = Number(p[k + 1]);
    return (
      ray(Number(p[k]) + 0.147622 * y, Number(p[k + 2]) - 0.35133 * y, true, r).filter(
        (hit) => hit.y > y,
      ).length %
        2 ===
      1
    );
  };
  const groups = shells(g);
  for (const [i, b] of groups.entries()) {
    if (!i) continue;
    if (
      !groups
        .slice(0, i)
        .some(
          (a) =>
            b.vertices.some((k) => contains(k, a.range)) ||
            a.vertices.some((k) => contains(k, b.range)),
        )
    )
      throw Error("Disconnected " + b.range.slot);
  }
}
