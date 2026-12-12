import type { GalleryMesh, WearableRing, WearablePoint } from "@scenurgy/asset-sdk";

/** Cross-section samples in the loft's local XZ plane. */
type Samples = [number, number][];

/** Clip indexed surface triangles against the panel stations. An exact
 * horizontal intersection can be wider than either neighbouring vertex
 * ring on a tilted arm, especially at the coarse tessellation.
 * @param draws - Actual compacted (and offset) liners.
 * @param at - Loft origin, in absolute bind metres.
 * @param heights - Requested section elevations, relative to that origin.
 * @returns A sample list at each elevation. Repeated edge samples are
 * harmless: only extrema enter the fit. */
function sections(draws: readonly GalleryMesh[], at: WearablePoint, heights: readonly number[]) {
  const cuts: Samples[] = heights.map(() => []);
  for (const { positions: p, indices } of draws) {
    // Only a rising edge contributes: on a closed two-sided mesh the
    // neighbouring triangle provides the opposite directed copy.
    for (let i = 0; i < indices.length; i++) {
      const a = 3 * (indices[i] ?? NaN),
        b = 3 * (indices[i % 3 === 2 ? i - 2 : i + 1] ?? NaN);
      const low = (p[a + 1] ?? NaN) - at[1],
        high = (p[b + 1] ?? NaN) - at[1];
      if (high <= low) continue;
      for (let k = 0; k < heights.length; k++) {
        const y = heights[k] ?? NaN;
        if (y < low || y > high) continue;
        const t = (y - low) / (high - low);
        cuts[k]?.push([
          (p[a] ?? NaN) * (1 - t) + (p[b] ?? NaN) * t - at[0],
          (p[a + 2] ?? NaN) * (1 - t) + (p[b + 2] ?? NaN) * t - at[2],
        ]);
      }
    }
  }
  return cuts;
}

/** @param points - Actual XZ cross-section. @param row - Preferred styling.
 * @param power - Superellipse exponent, circle at 1. @param margin - Angular
 * correction keeping the inscribed facets outside their circular sample.
 * @returns A best-centred station with radii large enough for the widest
 * sample in superellipse metric, plus a 3 mm construction clearance. */
function envelope(points: Samples, row: WearableRing, power: number, margin: number): WearableRing {
  if (!points.length) return row;
  let l = Infinity,
    r = -Infinity,
    back = Infinity,
    front = -Infinity;
  for (const [x, z] of points) {
    l = Math.min(l, x);
    r = Math.max(r, x);
    back = Math.min(back, z);
    front = Math.max(front, z);
  }
  const x = (l + r) / 2,
    z = (front + back) / 2,
    rx = Math.max((r - l) / 2, row[1]),
    rz = Math.max((front - back) / 2, row[2]);
  let factor = 1;
  // x = a·sin(t)^power, z = b·cos(t)^power. Raising both
  // normalized coordinates to 2/power eliminates the angular parameter.
  const q = 2 / power;
  for (const [u, v] of points) {
    const norm = (Math.abs((u - x) / rx) ** q + Math.abs((v - z) / rz) ** q) ** (1 / q);
    factor = Math.max(factor, norm * margin);
  }
  return [row[0], rx * factor + 0.003, rz * factor + 0.003, x, z];
}

/** @param draws - Actual skin-conforming liners. @param at - Local origin.
 * @param rows - Authored minimum shapes. @param power - Profile curvature.
 * @param level - Active detail level. @returns Measured plates. Intermediate
 * stations retain the real local muscle belly when the style has only two
 * widely spaced rings. The output remains bounded by 3N stations. */
export function wrap(
  draws: readonly GalleryMesh[],
  at: WearablePoint,
  rows: readonly WearableRing[],
  power: number,
  level: number,
): WearableRing[] {
  const dense: WearableRing[] = [];
  for (const [i, row] of rows.entries()) {
    const prev = rows[i - 1];
    if (prev) {
      const n = Math.min(3, Math.ceil((row[0] - prev[0]) / 0.055));
      for (let j = 1; j < n; j++) {
        const t = j / n;
        dense.push([
          prev[0] * (1 - t) + row[0] * t,
          prev[1] * (1 - t) + row[1] * t,
          prev[2] * (1 - t) + row[2] * t,
        ]);
      }
    }
    dense.push(row);
  }
  const samples = sections(
    draws,
    at,
    dense.map((row) => row[0]),
  );
  const correction = 1 / Math.cos(Math.PI / (level === 0 ? 24 : level === 1 ? 16 : 8));
  return dense.map((row, i) => envelope(samples[i] ?? [], row, power, correction));
}
