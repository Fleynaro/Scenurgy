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
  type BlockStreets,
} from "@scenurgy/settlement-pack/frontier";
import { corners } from "./street-lanes";

type Interval = readonly [number, number];
function uncovered(spans: readonly Interval[], ranges: readonly Interval[]) {
  let occupied = 0,
    longest = 0,
    from = 0,
    available = 0;
  for (const [first, last] of ranges) {
    let end = first;
    available += last - first;
    for (const [a, b] of spans) {
      const lo = Math.max(first, a),
        hi = Math.min(last, b);
      if (hi <= lo) continue;
      if (lo - end > longest) from = end;
      longest = Math.max(longest, lo - end);
      occupied += Math.max(0, hi - Math.max(lo, end));
      end = Math.max(end, hi);
    }
    if (last - end > longest) from = end;
    longest = Math.max(longest, last - end);
  }
  return { occupied, longest, from, available };
}

/** Independent QA for the indexed structural families in the fixture,
 * never a writer policy. Project ground-floor masonry jambs, including the
 * door opening between their endpoints. A roof, apron or nominal width
 * must not increase measured frontage. @param field - Cold signed world.
 * @param axis - Expected longitudinal dimension. @param slabs - Actual
 * indexed base/ground slabs. @param notch - Optional station interval
 * unavailable to the negative side (a deliberate signed polygon recess).
 * @param street - Optional single outlet of a multi-street survey.
 * @returns Both full-tangent gaps, including both ends, and eligible gaps
 * measured separately on the two sides of any intentional opening. */
export function inspectContinuity(
  field: SiteFrontier,
  axis: 0 | 1,
  slabs: (geometry: SiteGeometry, id: string) => { ground: number },
  notch?: Cell,
  street?: BlockStreets,
) {
  const graph = street ?? field.plan.blockStreets?.[0],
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
  for (const { item, port } of field.plan.districts ?? []) {
    if (street && port !== street.port) continue;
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
          // The commercial provider can retain either individual rendered
          // piers or the single attributed outer leaf around the same voids.
          const wall =
            part.part === "t0.f0.e1.wall" ||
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
    const head = spans[0],
      tail = spans.at(-1);
    return {
      owners: spans.length,
      // Distinguish filling an exposed end from closing a hole between
      // buildings. The mean over (owners + 1) is meaningful only with
      // strictly separated wall spans and positive holes at both ends.
      terminals: head && tail ? head[0] + length - tail[1] : length,
      separate: spans.every(([lo, hi], i) => lo > (spans[i - 1]?.[1] ?? 0) && hi < length),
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

/** Count a single winding of each horizontal indexed floor plate. In the
 * installed apartment and office fixtures each floor is a single solid slab;
 * for the house we measure only the base stone (never infer upper plates):
 * its two skins have opposite winding, vertical risers have zero plan area.
 * The roof, apron and balcony are neither usable floor area nor a second
 * footprint. @param mesh - Owner page in metres.
 * @param id - Exact stock instance. @returns Plate projections, not net leasable room area. */
export function slabAreas(mesh: SiteGeometry, id: string) {
  let ground = 0,
    all = 0;
  for (const batch of mesh.batches)
    for (const part of batch.parts) {
      if (part.owner !== id || (part.part !== "base.stone" && !/\.f\d+\.slab\./.test(part.part)))
        continue;
      const v = batch.positions;
      const at = (i: number) => Number(batch.indices[i]) * 3;
      for (let i = part.firstFace * 3; i < (part.firstFace + part.faceCount) * 3; i += 3) {
        const a = at(i),
          b = at(i + 1),
          c = at(i + 2);
        const twice =
          (Number(v[b]) - Number(v[a])) * (Number(v[c + 2]) - Number(v[a + 2])) -
          (Number(v[b + 2]) - Number(v[a + 2])) * (Number(v[c]) - Number(v[a]));
        if (twice <= 0) continue;
        if (part.part === "base.stone" || part.part.includes(".f0.")) ground += twice / 2;
        all += twice / 2;
      }
    }
  return { ground, all };
}
