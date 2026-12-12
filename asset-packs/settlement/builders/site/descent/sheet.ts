import type { SitePoint } from "../stream";
import type { Triangle } from "../cavern-check";

/** @param faces - One true face range (no decorative proxy).
 * @returns Its directed polygon after cancelling interior pairs.
 * Incidence is exact: a crack shorter than a survey epsilon is still
 * a crack. Only one exterior loop is admissible for each of these sheets.
 * The bounded degree also caps the quadratic projected perimeter check. */
function border(faces: readonly Triangle[]) {
  if (!faces.length || faces.length > 1024) return;
  const rim = new Map<string, readonly [SitePoint, SitePoint]>();
  for (const [a, b, c] of faces) {
    for (const [p, q] of [
      [a, b],
      [b, c],
      [c, a],
    ] as const) {
      const key = p.join("/") + ";" + q.join("/");
      if (rim.has(key)) return;
      if (!rim.delete(q.join("/") + ";" + p.join("/"))) rim.set(key, [p, q]);
    }
  }
  if (rim.size < 3 || rim.size > 160) return;
  const next = new Map<string, SitePoint>();
  for (const [p, q] of rim.values()) {
    const key = p.join("/");
    if (next.has(key)) return;
    next.set(key, q);
  }
  const polygon: SitePoint[] = [];
  const start = next.keys().next().value;
  if (start === undefined) return;
  let at = start;
  do {
    const p = next.get(at);
    if (!p) return;
    polygon.push(p);
    next.delete(at);
    at = p.join("/");
  } while (at !== start);
  return next.size ? undefined : polygon;
}

/** @param points - Transverse section or footprint in cyclic order.
 * @param i - Signed index near the current rim.
 * @returns A checked boundary point. Missing vertices are not inferred. */
function corner(points: readonly SitePoint[], i: number) {
  const p = points[(i + points.length) % points.length];
  if (!p) throw Error("Incomplete rock perimeter");
  return p;
}

/** @param upright - True for a lintel facing +Z (X,Y).
 * @returns Twice signed projected area and longest projected edge.
 * The three grades are read from above (+Y), hence use (Z,X). */
function sheetFrame(upright: boolean) {
  const i = upright ? 0 : 2,
    j = upright ? 1 : 0;
  const length = (a: SitePoint, b: SitePoint) => Math.hypot(b[i] - a[i], b[j] - a[j]);
  const cross = (a: SitePoint, b: SitePoint, c: SitePoint) =>
    (b[i] - a[i]) * (c[j] - a[j]) - (b[j] - a[j]) * (c[i] - a[i]);
  const span = (a: SitePoint, b: SitePoint, c: SitePoint) =>
    Math.max(length(a, b), length(b, c), length(c, a));
  return { i, j, cross, span };
}

/** @param faces - Independently read Float32 mesh.
 * @param upright - Rock wall rather than grade.
 * @returns Whether the actual triangles cover their projected domain
 * exactly once. Equal and opposite internal edges cancel in the winding
 * integral. A single simple boundary winds at most once; all triangles
 * having positive sign precludes overlapping interiors anywhere, not just
 * at a finite set of sample rays. Demand 0.5 mm of *altitude*, not just
 * positive signed area (which can hide a nearly folded long needle). */
export function openSheet(faces: readonly Triangle[], upright: boolean) {
  const edges = border(faces);
  if (!edges) return false;
  const { i, j, cross, span } = sheetFrame(upright);
  for (const [a, b, c] of faces) if (!(cross(a, b, c) > 0.0005 * span(a, b, c))) return false;
  const separated = (a: SitePoint, b: SitePoint, c: SitePoint, d: SitePoint, k: number) =>
    Math.min(Number(a[k]), Number(b[k])) > Math.max(Number(c[k]), Number(d[k]));
  for (let m = 0; m < edges.length; m++) {
    const a = corner(edges, m),
      b = corner(edges, m + 1);
    for (let n = m + 2; n < edges.length; n++) {
      if (!m && n === edges.length - 1) continue;
      const c = corner(edges, n),
        d = corner(edges, n + 1);
      if (
        separated(a, b, c, d, i) ||
        separated(c, d, a, b, i) ||
        separated(a, b, c, d, j) ||
        separated(c, d, a, b, j)
      )
        continue;
      if (cross(a, b, c) * cross(a, b, d) <= 0 && cross(c, d, a) * cross(c, d, b) <= 0)
        return false;
    }
  }
  return true;
}

/** @param source - Old rock section *after* corner transport. Its
 * interior diagonals were valid in a different shape and cannot be
 * retained merely because every original edge still has a partner.
 * @returns A non-crossing partition of the new positive-Z section.
 * Local greedy ears can choose good-looking triangles yet leave an
 * almost-collinear *last* chord. Optimise the smallest altitude over
 * the entire polygon instead. For ordered interval [i,j], joining i
 * to k to j leaves just two independent sub-polygons. Positive area
 * for every resulting triangle, with a simple projected perimeter,
 * excludes skipped corners or chords exterior to the actual cut by
 * winding. The independently read packet checks those conditions again.
 *
 * Bound: 32² pairs, at most C(32,3) split evaluations; 9 KiB of scratch.
 * The metric is in metres, independent of the number of collar samples.
 * A midpoint/centroid split has one sixth the area and at most two thirds
 * the parent span, retaining at least one quarter of its altitude.
 */
export function lintel(source: readonly Triangle[]): Triangle[] {
  const rim = border(source);
  if (!rim || rim.length > 32) throw Error("Unresolved rock perimeter");
  const { cross, span } = sheetFrame(true);
  const n = rim.length,
    score = new Float64Array(n * n),
    choice = new Uint8Array(n * n);
  for (let i = 0; i + 1 < n; i++) score[i * n + i + 1] = Infinity;
  for (let gap = 2; gap < n; gap++)
    for (let j = gap; j < n; j++) {
      const i = j - gap,
        cell = i * n + j,
        a = corner(rim, i),
        c = corner(rim, j);
      for (let k = i + 1; k < j; k++) {
        const b = corner(rim, k),
          area = cross(a, b, c);
        if (area <= 0) continue;
        const height = Math.min(
          area / span(a, b, c),
          Number(score[i * n + k]),
          Number(score[k * n + j]),
        );
        if (height > Number(score[cell])) {
          score[cell] = height;
          choice[cell] = k;
        }
      }
    }
  const result: Triangle[] = [];
  /** @param i - Left endpoint. @param j - Right endpoint.
   * Emit precisely n-2 oriented faces. A failed interval has no
   * substitute centre fan or permissive fallback in a folded ring. */
  function emit(i: number, j: number) {
    if (j - i <= 1) return;
    const k = Number(choice[i * n + j]);
    if (!(k > i && k < j) || !rim) throw Error("Folded rock perimeter");
    result.push([corner(rim, i), corner(rim, k), corner(rim, j)]);
    emit(i, k);
    emit(k, j);
  }
  emit(0, n - 1);
  return result;
}
