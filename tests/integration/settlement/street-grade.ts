import { expect } from "vitest";
import {
  buildFrontierBlock,
  frontierSide,
  type SiteFrontier,
  type StreetPlot,
} from "@scenurgy/settlement-pack/frontier";
import { corners } from "./street-lanes";

/** @param field - Ordinary cold result. A deliberately quadratic tiny-case
 * audit independent of both the proposal keys and the production pad visitor.
 * @returns Every authorized common sample, derived by intersecting the
 * two full closed rectangles. Also measure the true lateral clearance of
 * all indexed native surfaces, including the actual entrance walk. */
export function inspectGrade(field: SiteFrontier) {
  const plots = field.plan.districts ?? [];
  const rights = new Set<string>(),
    links: { a: StreetPlot; b: StreetPlot; axis: 0 | 1 }[] = [];
  const spans = new Map<string, readonly number[]>();
  const pitch = field.plan.cellSize;
  const xy = (p: StreetPlot, k: 0 | 1) => p.item.at[k];
  const extent = (p: StreetPlot, k: 0 | 1) =>
    ((p.item.turn % 2 === k ? p.item.width : p.item.depth) + 1) / 2;
  const interval = (p: StreetPlot, axis: 0 | 1) => {
    const key = p.item.id + ":" + String(axis),
      seen = spans.get(key);
    if (seen) return seen;
    const [x, z] = p.item.at,
      page = [Math.floor(x / frontierSide), Math.floor(z / frontierSide)] as const;
    const { geometry } = buildFrontierBlock(field, page);
    if (!geometry) throw Error("Lost common-grade building");
    let lo = Infinity,
      hi = -Infinity,
      door = false,
      walk = false;
    for (const batch of geometry.batches)
      for (const r of batch.parts)
        if (r.owner === p.item.id) {
          walk ||= r.part === "frontage.walk";
          door ||=
            r.part.includes(".f0.") &&
            (/\.entry\.(left|right)\.(glass|panel|wood)$/.test(r.part) ||
              r.part.includes(".door.leaf."));
          for (const q of corners(batch, r)) {
            const m = q[(2 * axis) as 0 | 2] + page[axis] * frontierSide * pitch;
            lo = Math.min(lo, m);
            hi = Math.max(hi, m);
          }
        }
    expect(door && walk && lo < hi).toBe(true);
    spans.set(key, [lo, hi]);
    return [lo, hi];
  };
  let minGap = Infinity,
    minCentres = Infinity;
  for (const [i, a] of plots.entries())
    for (const b of plots.slice(i + 1)) {
      const overlap = (k: 0 | 1) =>
        [
          Math.max(xy(a, k) - extent(a, k), xy(b, k) - extent(b, k)),
          Math.min(xy(a, k) + extent(a, k), xy(b, k) + extent(b, k)),
        ] as const;
      const [x0, x1] = overlap(0),
        [z0, z1] = overlap(1);
      if (x0 > x1 || z0 > z1) continue;
      const axis = a.item.turn % 2 ? 1 : 0;
      expect(a.item.turn).toBe(b.item.turn);
      expect(a.port).toBe(b.port);
      expect(a.item.y).toBe(b.item.y);
      expect(a.front).not.toEqual(b.front);
      // A swept alignment has one common native normal. For ordinary
      // streets the shared grade follows the common landing row; the two
      // houses may instead point independently along local bend chords.
      if (field.plan.blockStreets?.some((q) => q.promenade))
        expect(a.frontNormal).toEqual(b.frontNormal);
      else expect(a.front[axis ? 0 : 1]).toBe(b.front[axis ? 0 : 1]);
      expect(overlap(axis)[0]).toBe(overlap(axis)[1]);
      expect(axis ? x1 - x0 : z1 - z0).toBeGreaterThan(1);
      for (let x = x0; x <= x1; x++)
        for (let z = z0; z <= z1; z++) {
          const key = [x, z].join(":");
          expect(rights.has(key)).toBe(false);
          const t = field.sample(x, z);
          expect(t.y).toBe(a.item.y);
          expect(t.excluded || t.bridge || t.water).toBeFalsy();
          if (t.road) {
            expect(t.port).toBe(a.port);
            const k = axis ? 0 : 1;
            expect([a.front[k], b.front[k]]).toContain(k ? z : x);
          }
          for (const p of [a, b]) {
            expect(Math.abs(p.item.at[axis] - (axis ? z : x))).toBe(extent(p, axis));
            expect(key).not.toBe(p.front.join(":"));
          }
          rights.add(key);
        }
      const [left, right] = a.item.at[axis] < b.item.at[axis] ? [a, b] : [b, a];
      const gap = Number(interval(right, axis)[0]) - Number(interval(left, axis)[1]);
      expect(gap).toBeGreaterThan(pitch - 0.0001);
      minGap = Math.min(minGap, gap);
      minCentres = Math.min(minCentres, Math.abs(xy(a, axis) - xy(b, axis)) * pitch);
      links.push({ a, b, axis });
    }
  return { rights, links, minGap, minCentres };
}
