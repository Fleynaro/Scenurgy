import type { MotionVec as V } from "@scenurgy/asset-sdk";
import type { SourcePart } from "./native-types";
type UV = readonly [number, number];
const sub = (a: V, b: V): V => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const dot = (a: V, b: V) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const normal = (a: V, b: V, c: V): V => {
  const [x, y, z] = sub(b, a),
    [u, v, w] = sub(c, a);
  const p: V = [y * w - z * v, z * u - x * w, x * v - y * u],
    l = Math.hypot(...p) || 1;
  return [p[0] / l, p[1] / l, p[2] / l];
};
/** Deposit pigment along physical manufacturing seams, not silhouettes relative
 * to a light or camera. Coplanar triangulation diagonals are discarded. Native
 * authored hard-normal splits are welded by position for dihedral classification. */
export function detailByTopology(
  p: SourcePart,
  size: number,
  pixels: Uint8Array,
  project: (v: V) => UV,
  wear: number,
) {
  if (p.finish === "fabric" || p.chart === "visor" || p.chart === "fin") return;
  const verts: V[] = [],
    uv: UV[] = [],
    keys: string[] = [];
  for (let i = 0; i < p.p.length; i += 3) {
    const v: V = [p.p[i]!, p.p[i + 1]!, p.p[i + 2]!];
    verts.push(v);
    uv.push(project(v));
    keys.push(v.join(","));
  }
  interface Edge {
    a: number;
    b: number;
    n: V;
    crease: number;
    faces: number;
  }
  const edges = new Map<string, Edge>();
  for (let i = 0; i < p.i.length; i += 3) {
    const ia = p.i[i]!,
      ib = p.i[i + 1]!,
      ic = p.i[i + 2]!,
      ids = [ia, ib, ic],
      n = normal(verts[ia]!, verts[ib]!, verts[ic]!);
    for (let k = 0; k < 3; k++) {
      const a = ids[k]!,
        b = ids[(k + 1) % 3]!,
        ka = keys[a]!,
        kb = keys[b]!,
        key = ka < kb ? ka + ";" + kb : kb + ";" + ka,
        hit = edges.get(key);
      if (hit) {
        hit.crease = Math.max(hit.crease, 1 - Math.max(-1, Math.min(1, dot(hit.n, n))));
        hit.faces++;
      } else edges.set(key, { a, b, n, crease: 0, faces: 1 });
    }
  }
  const dust = new Uint8Array(size * size);
  const bare = p.chart === "fin" || p.chart === "knee",
    precise = [
      "helmet",
      "fin",
      "chest",
      "pouch",
      "belt",
      "cod",
      "backPanel",
      "instrument",
    ].includes(p.chart);
  for (const e of edges.values()) {
    const sharp = e.faces === 1 ? 0.59 : e.crease;
    if (sharp < (precise ? 0.24 : 0.42)) continue;
    const a = uv[e.a]!,
      b = uv[e.b]!,
      dx =
        (b[0] - a[0] > 0.5 ? b[0] - a[0] - 1 : b[0] - a[0] < -0.5 ? b[0] - a[0] + 1 : b[0] - a[0]) *
        size,
      dy = (b[1] - a[1]) * size;
    if (
      Math.abs(dx) + Math.abs(dy) < 0.8 ||
      Math.abs(dx) > 0.45 * size ||
      Math.abs(dy) > 0.6 * size
    )
      continue;
    const x = a[0] * size,
      y = a[1] * size,
      len = Math.hypot(dx, dy),
      steps = Math.ceil(len * 1.1),
      radius = Math.max(1.05, size * (precise ? 0.0038 : 0.0034)),
      r = Math.ceil(radius);
    for (let k = 0; k <= steps; k++) {
      const px = x + (dx * k) / steps - 0.5,
        py = y + (dy * k) / steps - 0.5,
        cx = Math.round(px),
        cy = Math.round(py);
      for (let j = cy - r; j <= cy + r; j++) {
        if (j < 0 || j >= size) continue;
        for (let i = cx - r; i <= cx + r; i++) {
          const d = Math.hypot(i - px, j - py);
          if (d >= radius) continue;
          const ix = j * size + (((i % size) + size) % size);
          const value = Math.round(255 * Math.min(1, sharp * 0.89) * (1 - d / radius) ** 1.4);
          if (dust[ix]! < value) dust[ix] = value;
        }
      }
    }
  }
  for (let i = 0; i < dust.length; i++)
    if (dust[i]) {
      const o = 4 * i,
        q = dust[i]! / 255,
        edge = q * (0.27 + 0.29 * wear) * (precise ? 1 : 0.74);
      const target = bare ? [134, 139, 123] : [66, 61, 51];
      for (let k = 0; k < 3; k++)
        pixels[o + k] = Math.round(pixels[o + k]! * (1 - edge) + target[k]! * edge);
    }
  return dust;
}
