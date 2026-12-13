import { required, type DeckStock, type Loop, type Point } from "./stock";

type Edge = { mid: number; left: number; right: number };
/** A convex cut is an interval on any vertical line. Sample between two X
 * events, then evaluate the same two edges at both events. This avoids an
 * ambiguous choice at polygon vertices and vertical hole boundaries. */
function span(loop: Loop, a: number, b: number): [Edge, Edge] | undefined {
  const x = (a + b) * 0.5;
  const edges: Edge[] = [];
  for (let i = 0; i < loop.length; i++) {
    const p = required(loop[i]),
      q = required(loop[(i + 1) % loop.length]);
    if (p[0] <= x === q[0] <= x) continue;
    const dz = (q[1] - p[1]) / (q[0] - p[0]),
      at = (u: number) => p[1] + dz * (u - p[0]);
    edges.push({ mid: at(x), left: at(a), right: at(b) });
  }
  if (!edges.length) return;
  if (edges.length !== 2) throw RangeError("A deck footprint must be convex");
  const lo = required(edges[0]),
    hi = required(edges[1]);
  return lo.mid < hi.mid ? [lo, hi] : [hi, lo];
}
/** Clip a trapezoid to one side of a panel seam. It stays convex, even at
 * a narrow sliver alongside the rounded ends of the service wells. */
function clip(loop: Loop, z: number, keepAbove: boolean) {
  const out: Point[] = [];
  for (let i = 0; i < loop.length; i++) {
    const a = required(loop[i]),
      b = required(loop[(i + 1) % loop.length]);
    const inside = (p: Point) => (keepAbove ? p[1] >= z : p[1] <= z);
    if (inside(a)) out.push(a);
    if (inside(a) !== inside(b)) {
      const t = (z - a[1]) / (b[1] - a[1]);
      out.push([a[0] + (b[0] - a[0]) * t, z]);
    }
  }
  return out;
}
/** Integer avalanche at panel addresses, independent of sweep order. */
function fraction(x: number, z: number, seed: number) {
  let h =
    Math.imul(x + 349, 0x45d9f3b) ^
    Math.imul(z + 141, 0x27d4eb2d) ^
    Math.imul(seed + 1, 0x632be59b);
  h = Math.imul(h ^ (h >>> 16), 0x45d9f3b);
  return ((h ^ (h >>> 15)) >>> 0) / 4294967296;
}
/** Partition the whole hull once around the actual recesses and transfer
 * toes. No continuous hidden slab behind a recessed floor. Only the optical
 * layer uses a finer pitch; the contact event list never depends on LOD. */
export function hullPlating(k: DeckStock, outer: Loop, holes: Loop[]) {
  const { c, layout } = k.p,
    w = layout.halfWidth;
  const cuts = new Set<number>([outer, ...holes].flatMap((l) => l.map(([x]) => x)));
  // Both gap edges are real events. Even at far LOD keep this order for
  // construction contacts; drop only the finer transverse cosmetic seams.
  const pitch = c.deckPitch,
    g = c.deckSeam;
  for (let i = Math.ceil(-w / pitch); i * pitch < w; i++) {
    const x = i * pitch;
    cuts.add(x);
    if (x + g < w) cuts.add(x + g);
  }
  const sorted = [...cuts].sort((a, b) => a - b);
  for (let i = 1; i < sorted.length; i++) {
    const a = required(sorted[i - 1]),
      b = required(sorted[i]);
    if (b - a < 1e-6) continue;
    const host = span(outer, a, b);
    if (!host) throw RangeError("Cut outside deck");
    const exclusions = holes
      .map((h) => span(h, a, b))
      .filter((e): e is [Edge, Edge] => !!e)
      .sort((u, v) => u[0].mid - v[0].mid);
    const x = (a + b) * 0.5,
      col = Math.floor(x / pitch),
      seam = x - col * pitch < g;
    const dz = pitch * 1.18,
      offset = (col % 2 === 0 ? 0 : c.deckVeer) * dz;
    const draw = (lo: Edge, hi: Edge) => {
      if (hi.mid < lo.mid - 1e-6) throw RangeError("Overlapping deck recesses");
      if (hi.mid <= lo.mid + 1e-7) return;
      const loop: Loop = [
        [a, lo.left],
        [b, lo.right],
        [b, hi.right],
        [a, hi.left],
      ];
      k.flat("floor", "field", "plate", loop, 0, "solid");
      if (k.lod === 2 || seam) {
        k.flat("floor", "field", k.lod !== 2 && seam ? "seam" : "plate", loop, 0);
        return;
      }
      const start = Math.floor((Math.min(lo.left, lo.right) - offset) / dz);
      const stop = Math.floor((Math.max(hi.left, hi.right) - offset) / dz);
      for (let row = start; row <= stop; row++) {
        const z = offset + row * dz,
          mid = clip(clip(loop, z, true), z + dz, false);
        const id = "plate." + String(100 + col) + "." + String(100 + row),
          r = fraction(col, row, c.deckSeed);
        k.flat(
          id,
          "plate",
          r < c.deckAccents ? "ochre" : r < 0.42 ? "brushed" : "plate",
          clip(mid, z + g, true),
          0,
        );
        k.flat("floor", "field", "seam", clip(mid, z + g, false), 0);
      }
    };
    let cursor = host[0];
    for (const [l, r] of exclusions) {
      draw(cursor, l);
      cursor = r;
    }
    draw(cursor, host[1]);
  }
}
