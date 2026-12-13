import { occupiedPages } from "./street-seams";
import { expect } from "vitest";
import type { Cell, SiteGeometry } from "@scenurgy/settlement-pack";
import {
  buildFrontierBlock,
  frontierSide,
  frontierPacketBytes,
  densePageBytes,
  verifyFrontierStock,
  type SiteFrontier,
} from "@scenurgy/settlement-pack/frontier";
import { corners } from "./street-lanes";

type Interval = readonly [number, number];
function uncovered(spans: readonly Interval[], ranges: readonly Interval[]) {
  let occupied = 0,
    longest = 0,
    available = 0;
  for (const [first, last] of ranges) {
    let end = first;
    available += last - first;
    for (const [a, b] of spans) {
      const lo = Math.max(first, a),
        hi = Math.min(last, b);
      if (hi <= lo) continue;
      longest = Math.max(longest, lo - end);
      occupied += Math.max(0, hi - Math.max(lo, end));
      end = Math.max(end, hi);
    }
    longest = Math.max(longest, last - end);
  }
  return { occupied, longest, available };
}

/** Independent QA for the indexed structural families in the fixture,
 * never a writer policy. Project ground-floor masonry jambs, including the
 * door opening between their endpoints. A roof, apron or nominal width
 * must not increase measured frontage. @param field - Cold signed world.
 * @param axis - Expected longitudinal dimension. @param slabs - Actual
 * indexed base/ground slabs. @param notch - Optional station interval
 * unavailable to the negative side (a deliberate signed polygon recess).
 * @returns Both full-tangent gaps, including both ends, and eligible gaps
 * measured separately on the two sides of any intentional opening. */
export function inspectContinuity(
  field: SiteFrontier,
  axis: 0 | 1,
  slabs: (geometry: SiteGeometry, id: string) => { ground: number },
  notch?: Cell,
) {
  const graph = field.plan.blockStreets?.[0],
    pitch = field.plan.cellSize;
  if (!graph?.promenade || !graph.walkWidth) throw Error("Missing measured sidewalk");
  const ends = graph.promenade;
  const [a, b] = ends[0][axis] < ends[1][axis] ? ends : ([ends[1], ends[0]] as const);
  const cross = axis === 1 ? 0 : 1;
  const slope = (b[cross] - a[cross]) / (b[axis] - a[axis] - 4);
  const norm = Math.hypot(1, slope),
    scale = norm * pitch;
  const length = (b[axis] - a[axis] - 5) * scale;
  const whole = length + 2 * pitch * (1 + Math.hypot(1, slope / 2));
  const start = a[axis] + 3;
  const negative: Interval[] = [],
    positive: Interval[] = [];
  let plates = 0,
    minClear = Infinity;
  for (const { item } of field.plan.districts ?? []) {
    let first = Infinity,
      last = -Infinity,
      doorMin = Infinity,
      doorMax = -Infinity;
    let near = Infinity,
      far = -Infinity;
    const side = Math.sign(item.at[cross] - a[cross] - slope * (item.at[axis] - a[axis] - 2));
    for (const page of occupiedPages(item)) {
      const { geometry } = buildFrontierBlock(field, page);
      if (!geometry) throw Error("Missing measured frontage");
      expect(frontierPacketBytes(geometry)).toBeLessThan(densePageBytes);
      expect(verifyFrontierStock(field, page, geometry)).toBe(true);
      plates += slabs(geometry, item.id).ground;
      // Subtract the signed anchor in station units first. Start and end
      // transitions are not counted as a buildable commercial frontage.
      const origin = (d: 0 | 1) => (page[d] * frontierSide + (frontierSide - 1) / 2 - a[d]) * pitch;
      for (const batch of geometry.batches)
        for (const part of batch.parts) {
          if (part.owner !== item.id || part.part.startsWith("frontage.")) continue;
          const wall =
            /^(front\.f0\.pier\d+\.|(?:w0\.f0\.e0|t0\.f0\.e1)\.(?:pier\d+|end)\.wall$)/.test(
              part.part,
            );
          const door =
            part.part.includes(".f0.") &&
            (/\.entry\.(left|right)\.(glass|panel|wood)$/.test(part.part) ||
              part.part.includes(".door.leaf."));
          for (const q of corners(batch, part)) {
            const u = q[axis === 0 ? 0 : 2] + origin(axis) - 2 * pitch,
              v = q[cross === 0 ? 0 : 2] + origin(cross);
            const along = (u + v * slope) / norm - scale / 2;
            const across = (side * (v - u * slope)) / norm;
            minClear = Math.min(minClear, across - (0.247 * pitch + 0.12 + graph.walkWidth));
            if (wall) {
              first = Math.min(first, along);
              last = Math.max(last, along);
              near = Math.min(near, across);
              far = Math.max(far, across);
            }
            if (door) {
              doorMin = Math.min(doorMin, along);
              doorMax = Math.max(doorMax, along);
            }
          }
        }
    }
    expect(first < doorMin && doorMin < doorMax && doorMax < last).toBe(true);
    // The actual front is a thin facing wall, not a side of a rotated hull.
    expect(far - near).toBeLessThan(0.5);
    expect(first >= 0 && last <= length).toBe(true);
    (side > 0 ? positive : negative).push([first, last]);
  }
  expect(minClear).toBeGreaterThan(0);
  const summary = (spans: Interval[], exclude?: Cell) => {
    spans.sort((p, q) => p[0] - q[0]);
    const full: Interval[] = [[0, length]];
    const allowed: Interval[] = exclude
      ? [
          [0, (exclude[0] - start) * scale],
          [(exclude[1] - start) * scale, length],
        ]
      : full;
    return {
      owners: spans.length,
      all: uncovered(spans, full),
      eligible: uncovered(spans, allowed),
    };
  };
  const minus = summary(negative, notch),
    plus = summary(positive);
  return {
    minus,
    plus,
    plates,
    minClear,
    whole,
    length,
    worst: Math.max(minus.eligible.longest, plus.eligible.longest),
    total: minus.eligible.occupied + plus.eligible.occupied,
  };
}
