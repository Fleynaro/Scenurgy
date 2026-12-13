import type { Paint } from "../identity";
import type { ApronStock, Rect } from "../stock";

/** A manufactured panel is cut into transverse strips. The edge profile
 * is the exact corner arc sampled near its tangencies, not a square texture.
 * The two white ends, coloured middle and surrounding frame cover a single
 * plane exactly once, including every chamfer and the centre joint. */
function panel(k: ApronStock, id: string, b: Rect, bright: boolean, marked: boolean) {
  const { x0, x1, z0, z1 } = b,
    c = k.c,
    width = x1 - x0,
    len = z1 - z0;
  // Narrow plate labels already have the surrounding border of the next
  // row. Keep this inlay a single quad, not a second concentric frame.
  if (marked && !bright && len < 1.4) {
    k.tile(id, "stop", "ivory", x0, x1, z0, z1);
    return;
  }
  // Scale grout against the short axis. Limit each return to 9% of
  // the pitch so a white cap (minimum 12% after insetting) keeps a
  // straight section. Capping lateral radius preserves a positive core.
  const frame = Math.min(width, len) * c.panelGap;
  const start = z0 + frame,
    end = z1 - frame;
  const r = k.lod === 2 ? 0 : Math.min(width * 0.36, len * 0.09, Math.min(width, len) * c.corner);
  const core: Paint = bright ? "amber" : marked ? "ivory" : "light";
  const cap: Paint = bright ? "ivory" : core;
  const front = start + (end - start) * c.whiteShare,
    rear = end - (end - start) * c.whiteShare;
  const shade = id + ".frame";
  // Far cells retain painted bars and their true spans but omit corner
  // samples and sub-centimetre trim. Grey gutters simplify to one field.
  if (k.lod === 2) {
    if (!bright) {
      k.tile(id, "panel", core, x0, x1, z0, z1);
      return;
    }
    k.tile(id + ".endA", "stop", cap, x0, x1, z0, front);
    k.tile(id, "stripe", core, x0, x1, front, rear);
    k.tile(id + ".endB", "stop", cap, x0, x1, rear, z1);
    return;
  }
  k.tile(shade, "frame", "grout", x0, x1, z0, start);
  k.tile(shade, "frame", "grout", x0, x1, end, z1);
  // For a slice through a circular return use x² + z² = r². Absolute
  // depth from the tangency gives the same distance at either end;
  // clamp tiny negative radicands introduced by roundoff.
  const edge = (z: number) => {
    const offset = Math.max(0, r - Math.min(z - start, end - z));
    return frame + r - Math.sqrt(Math.max(0, r * r - offset * offset));
  };
  const divide = [start, end];
  if (bright) divide.push(front, rear);
  // One extra sample near the 45-degree tangent (.31 ≈ 1−cos π/4)
  // rounds the near view. Middle distance keeps only the tangencies.
  if (k.lod === 0) divide.push(start + r * 0.31, start + r, end - r, end - r * 0.31);
  else divide.push(start + r, end - r);
  divide.sort((a, b) => a - b);
  for (let j = 1; j < divide.length; j++) {
    const a = divide[j - 1] ?? start,
      b = divide[j] ?? end;
    if (b - a < 1e-6) continue;
    const left = edge(a),
      right = edge(b),
      mid = (a + b) * 0.5;
    const label = bright && mid < front ? id + ".endA" : bright && mid > rear ? id + ".endB" : id;
    k.plane(shade, "frame", "grout", [x0, a], [x0 + left, a], [x0 + right, b], [x0, b]);
    k.plane(shade, "frame", "grout", [x1 - left, a], [x1, a], [x1, b], [x1 - right, b]);
    k.plane(
      label,
      label !== id ? "stop" : bright ? "stripe" : "panel",
      label === id ? core : cap,
      [x0 + left, a],
      [x1 - left, a],
      [x1 - right, b],
      [x0 + right, b],
    );
  }
}
/** A longitudinal lane can be independently resized. The host chooses its
 * two end stations; the nearest integer number of repetitions spans them
 * exactly, so an arbitrary hull depth never leaves a narrow final sliver. */
export function appendLane(
  k: ApronStock,
  id: string,
  b: Rect,
  amber = true,
  rows = amber ? k.c.railRows : 1,
) {
  const { x0, x1, z0, z1 } = b;
  if (!(x1 > x0 && z1 > z0 && Number.isInteger(rows) && rows > 0 && rows <= 4))
    throw RangeError("Invalid lane cut");
  const c = k.c,
    n = Math.max(1, Math.round((z1 - z0) / c.tilePitch));
  if (n > 40) throw RangeError("Lane repetition limit");
  const row = (i: number) => x0 + ((x1 - x0) * i) / rows;
  const end = (j: number) => z0 + ((z1 - z0) * j) / n;
  for (let j = 0; j < n; j++) {
    const first = end(j),
      last = end(j + 1);
    const label = id + ".b" + String(j),
      span = last - first;
    // A narrow returning porcelain cross strip replaces part of every
    // selected bay, but never changes the pitches of its neighbours.
    // Coprime periods (13 and 17) vary isolated white markers across
    // a lane without consuming mutable random state in either mesh pass.
    // The doublet strip occupies 17% of a panel regardless of its pitch.
    const tag = amber && k.lod !== 2 && ((j * 13 + c.panelSeed) % 17) / 17 < c.repeatBias;
    const offset = tag ? span * 0.17 : 0;
    for (let i = 0; i < rows; i++) {
      const p = label + "." + String(i),
        a = row(i),
        e = row(i + 1);
      if (tag) panel(k, p + ".tag", { x0: a, x1: e, z0: first, z1: first + offset }, false, true);
      panel(
        k,
        p,
        { x0: a, x1: e, z0: first + offset, z1: last },
        amber,
        !amber && (j * 7 + c.panelSeed) % 13 === 0,
      );
    }
  }
}
/** Crossing blocks run between roundels and across both end passages.
 * Route labels stay the same when small seams collapse at a distance. */
export function appendCrossing(k: ApronStock, id: string, b: Rect) {
  const { x0, x1, z0, z1 } = b;
  const n = Math.max(1, Math.round((x1 - x0) / k.c.tilePitch));
  for (let i = 0; i < n; i++) {
    const a = x0 + ((x1 - x0) * i) / n,
      c = x0 + ((x1 - x0) * (i + 1)) / n,
      m = (z0 + z1) / 2;
    // Keep each of the two nearest transverse panels at least .9 m
    // deep; narrower crossings have room for only one service cover.
    if (k.lod === 0 && z1 - z0 > 1.8) {
      panel(k, id + "." + String(i) + "a", { x0: a, x1: c, z0, z1: m }, false, false);
      panel(k, id + "." + String(i) + "b", { x0: a, x1: c, z0: m, z1 }, false, false);
    } else panel(k, id + "." + String(i), { x0: a, x1: c, z0, z1 }, false, false);
  }
}
/** Two marked lanes on either side of a narrower, unpainted spine. */
export function appendLanePair(k: ApronStock, id: string, b: Rect) {
  const { x0, x1, z0, z1 } = b,
    w = x1 - x0,
    m = (x0 + x1) / 2,
    r = w * 0.5 * k.c.laneSplit,
    edge = w * 0.5 * k.c.inkWidth;
  k.tile(id + ".L.edge", "border", "ink", x0, x0 + edge, z0, z1);
  k.tile(id + ".R.edge", "border", "ink", x1 - edge, x1, z0, z1);
  appendLane(k, id + ".L", { x0: x0 + edge, x1: m - r, z0, z1 });
  appendLane(k, id + ".R", { x0: m + r, x1: x1 - edge, z0, z1 });
  appendLane(k, id + ".centre", { x0: m - r, x1: m + r, z0, z1 }, false);
}
