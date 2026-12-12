import type { Aircraft } from "../mesh";
import { ordinate } from "../foils/profile";
import { crown, mix, point, sill } from "./skin";
import { stations } from "./profile";

/** One tile of the pressure shell, in fractions of the full body length.
 * The same tile boundaries locate its door frame, entry port and seat cuts. */
interface Bay {
  start: number;
  end: number;
  door: boolean;
  freight: boolean;
  escape: boolean;
  num: number;
}

/** @param a - Airframe, including the section and deck count.
 * @param row - Zero-based deck number. @param door - Full-height door rather than glazing.
 * @param freight - Whether to raise the lintel for a freight hatch.
 * @returns Angular centre and half-height measured in quarter turns. The frame
 * sampler and the root clearance check must use exactly the same angles. */
export function belt(a: Aircraft, row: number, door: boolean, freight: boolean) {
  const p = a.p,
    low = mix(sill, crown, row / p.decks),
    high = mix(sill, crown, (row + 1) / p.decks);
  const h =
    (high - low) *
    (door
      ? freight
        ? 0.431
        : 0.29 + 0.00145 * p.doorHeight
      : p.windowShape === "panoramic"
        ? 0.136 + 0.0012 * p.windowHeight
        : 0.048 + 0.00113 * p.windowHeight);
  const q = door ? mix(low, high, 0.05) + h : mix(low, high, 0.36 + 0.0028 * p.windowLine);
  return { h, q };
}

/** @param a - Airframe and shared foil field. @param door - Which belt to project.
 * @param freight - Reserve both sides of a wide loading pair.
 * @returns Longitudinal shadow cast by the neutral foils across the opening.
 * Sample the wall in angle, then project the vertical range of each small
 * strip onto the matching rib. Overlap with the NACA section, including
 * camber, incidence and tier stagger, reserves the surrounding two chord
 * intervals. This keeps the result independent of rendering detail. */
function shadow(a: Aircraft, door: boolean, freight: boolean) {
  const { p, d } = a,
    { barrel, tail } = stations(p);
  const tiers = { none: 0, single: 1, biplane: 2, triplane: 3 }[p.wingLayout];
  let from = tail,
    to = barrel;
  for (let row = 0; row < p.decks; row++) {
    const { q, h } = belt(a, row, door, freight);
    for (let i = 0; i <= 12; i++) {
      const angle = q - h + (h * i) / 6;
      const [x] = point(a, 1, barrel, angle);
      if (2 * x > p.span) continue;
      const lower = point(a, 1, barrel, Math.max(q - h, angle - h / 12))[1],
        upper = point(a, 1, barrel, Math.min(q + h, angle + h / 12))[1],
        rib = d.wing((2 * x) / p.span);
      for (let k = 0; k < tiers; k++) {
        const y = rib.y + (k * p.height * p.tierGap) / 100,
          z = rib.z + (k * p.stagger * p.rootChord * p.length) / 10000;
        for (let j = 0; j <= 48; j++) {
          const u = j / 48;
          if (y + ordinate(rib, u, 1) < lower || y + ordinate(rib, u, -1) > upper) continue;
          const t = 0.5 + (rib.chord * u - z) / p.length;
          from = Math.min(from, t - rib.chord / p.length / 48);
          to = Math.max(to, t + rib.chord / p.length / 48);
        }
      }
    }
  }
  return { from: Math.max(barrel, from), to: Math.min(tail, to) };
}

/** @param a - Resolved wing, body and cabin. @param cells - Original ordered list.
 * @returns The same number of panes and exits, in the same relative order
 * within each group. Preserve the unaltered pitch whenever an exit can trade
 * positions with glazing above a low spar. If the glazing itself conflicts,
 * reserve an unpierced web and redistribute the requested cells on both sides.
 * A completely engulfed barrel has no geometric solution at this eye line.
 * Preserve the requested inventory there instead of emitting zero-width bays. */
export function clearRoots(a: Aircraft, cells: Bay[]): Bay[] {
  if (!cells.length || a.p.wingLayout === "none") return cells;
  const { barrel, tail } = stations(a.p);
  const pane = shadow(a, false, false),
    door = shadow(
      a,
      true,
      cells.some((c) => c.freight),
    );
  const crosses = (b: Bay, zone: ReturnType<typeof shadow>) =>
    zone.to > zone.from && b.end > zone.from && b.start < zone.to;
  const clearPane = pane.to <= pane.from;
  if (clearPane) {
    // Search outward between adjacent exits. Sliding a leaf past n identical
    // window pitches changes neither the outside boundaries nor any other door.
    for (let i = 0; i < cells.length; i++) {
      const current = cells[i];
      if (!current?.door || !crosses(current, door)) continue;
      let best = i;
      for (const sign of [-1, 1]) {
        for (let j = i + sign; j >= 0 && j < cells.length; j += sign) {
          const peer = cells[j];
          if (!peer || peer.door) break;
          const width = current.end - current.start,
            start = sign < 0 ? peer.start : peer.end - width;
          if (!crosses({ ...current, start, end: start + width }, door)) {
            if (best === i || Math.abs(j - i) < Math.abs(best - i)) best = j;
            break;
          }
        }
      }
      if (best === i) continue;
      const begin = Math.min(i, best),
        stop = Math.max(i, best);
      let cursor = cells[begin]?.start ?? barrel;
      cells.splice(i, 1);
      cells.splice(best, 0, current);
      for (let j = begin; j <= stop; j++) {
        const b = cells[j];
        if (!b) continue;
        const size = b.end - b.start;
        b.start = cursor;
        cursor += size;
        b.end = cursor;
      }
    }
  }
  if (cells.every((b) => !crosses(b, b.door ? door : pane))) return cells;
  const left = Math.min(a.p.windows ? pane.from : tail, a.p.doors ? door.from : tail),
    right = Math.max(a.p.windows ? pane.to : barrel, a.p.doors ? door.to : barrel);
  const free = left - barrel + tail - right;
  if (free < (tail - barrel) * 0.025) return cells;
  // A continuous position in the old list would fall inside a window.
  // Snap to its nearest joint, so the two pitch scales remain comparable.
  const cut = mix(barrel, tail, (left - barrel) / free);
  const split = cells.findIndex((c) => (c.start + c.end) / 2 >= cut);
  const seam = split === -1 ? tail : (cells[split]?.start ?? tail);
  return cells.map((b) => {
    const fore = b.end <= seam + 1e-10;
    const project = (t: number) =>
      fore
        ? mix(barrel, left, (t - barrel) / (seam - barrel))
        : mix(right, tail, (t - seam) / (tail - seam));
    return { ...b, start: project(b.start), end: project(b.end) };
  });
}
