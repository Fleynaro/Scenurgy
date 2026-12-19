/** Canvas coordinates, normalized to the UV bounds with origin at the top-left. */
export interface PanelWindow {
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly height: number;
}
type Point = readonly [number, number];
const side = (a: Point, b: Point, p: Point) =>
  (b[0] - a[0]) * (p[1] - a[1]) - (b[1] - a[1]) * (p[0] - a[0]);
const epsilon = 1e-6;
function chain(points: readonly Point[]) {
  const rim: Point[] = [];
  for (const p of points) {
    while (rim.length > 1 && side(rim[rim.length - 2]!, rim[rim.length - 1]!, p) <= epsilon)
      rim.pop();
    rim.push(p);
  }
  rim.pop();
  return rim;
}
function spanAt(rim: readonly Point[], y: number) {
  let lo = Infinity,
    hi = -Infinity;
  for (let i = 0; i < rim.length; i++) {
    const [xa, ya] = rim[i]!,
      [xb, yb] = rim[(i + 1) % rim.length]!;
    if (y < Math.min(ya, yb) - epsilon || y > Math.max(ya, yb) + epsilon) continue;
    if (Math.abs(yb - ya) <= epsilon) {
      lo = Math.min(lo, xa, xb);
      hi = Math.max(hi, xa, xb);
    } else {
      const px = xa + (xb - xa) * Math.min(1, Math.max(0, (y - ya) / (yb - ya)));
      lo = Math.min(lo, px);
      hi = Math.max(hi, px);
    }
  }
  return { y, lo, hi };
}
/** A convex authored glass silhouette has no cut-outs. Its display can occupy
 * the maximum-area rectangular content box without a label, gauge or contact
 * extending beyond the physical bevel. Old uncut rectangles remain at exact
 * scale. Calculate only when the screen mounts (never per texture frame).
 *
 * Consider horizontal slices on a 1/64 UV grid as well as silhouette vertices.
 * The selected top and bottom spans need only overlap: all four corners then
 * lie inside the UV hull, so convexity proves that the entire box fits. */
export function panelWindow(uv: Float32Array, indices: ArrayLike<number>): PanelWindow | undefined {
  const used = new Set<number>(),
    points: Point[] = [];
  for (let i = 0; i < indices.length; i++) {
    const v = Number(indices[i]);
    if (used.has(v)) continue;
    used.add(v);
    const x = uv[v * 2],
      y = uv[v * 2 + 1];
    if (x === undefined || y === undefined || !Number.isFinite(x + y)) return;
    points.push([x, 1 - y]);
  }
  points.sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  // Use only vertex indices referenced by the installed face, not the unused
  // portion of an originally batched display/trim stream.
  const sorted = points.filter(
    (p, i) =>
      i === 0 || Math.abs(p[0] - points[i - 1]![0]) + Math.abs(p[1] - points[i - 1]![1]) > epsilon,
  );
  const rim = [...chain(sorted), ...chain([...sorted].reverse())];
  if (rim.length < 3) return;
  if (
    rim.length === 4 &&
    [
      [0, 0],
      [1, 0],
      [1, 1],
      [0, 1],
    ].every(([x, y]) => rim.some((p) => Math.abs(p[0] - x!) + Math.abs(p[1] - y!) < 0.002))
  )
    return;
  const cx = rim.reduce((a, p) => a + p[0], 0) / rim.length,
    cy = rim.reduce((a, p) => a + p[1], 0) / rim.length;
  // A 4% radial inset covers real slightly overlapping retainers and leaves
  // an unlit lip. Important content doesn't simply touch a UV clamp line.
  const inset = rim.map(([x, y]): Point => [cx + 0.96 * (x - cx), cy + 0.96 * (y - cy)]);
  const rows = [...Array.from({ length: 65 }, (_, i) => i / 64), ...inset.map((p) => p[1])]
    .map((y) => spanAt(inset, y))
    .filter((s) => Number.isFinite(s.lo))
    .sort((a, b) => a.y - b.y);
  let largest = 0,
    result: PanelWindow | undefined;
  for (let i = 0; i < rows.length; i++)
    for (let j = i + 1; j < rows.length; j++) {
      const top = rows[i]!,
        bottom = rows[j]!,
        x = Math.max(top.lo, bottom.lo);
      const height = bottom.y - top.y,
        width = Math.min(top.hi, bottom.hi) - x;
      if (width <= epsilon || height <= epsilon) continue;
      const area = width * height;
      if (area <= largest) continue;
      largest = area;
      result = { x, y: top.y, width, height };
    }
  return result;
}
