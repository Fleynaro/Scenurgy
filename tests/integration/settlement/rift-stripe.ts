import { assert, expect } from "vitest";
import type { SiteGeometry } from "@scenurgy/settlement-pack";

/** @param mesh - Exact owner, not the terrain height sampler.
 * @param x - Lateral point across the protected walking strip.
 * @param z - Signed sample along the grade. @param h - Intended surface.
 * @returns Name, up-component of the geometric unit normal and height of
 * the supporting triangle. Discard the surface overhead on a direct ray.
 * Reader labels and interpolated vertex normals cannot certify this. */
function cut(mesh: SiteGeometry, x: number, z: number, h: number) {
  let answer: { part: string; up: number; y: number } | undefined;
  for (const { positions: p, indices, parts } of mesh.batches)
    for (const r of parts) {
      if (!r.part.startsWith("descent:")) continue;
      for (let i = r.firstFace * 3; i < (r.firstFace + r.faceCount) * 3; i += 3) {
        const a = 3 * Number(indices[i]),
          b = 3 * Number(indices[i + 1]),
          c = 3 * Number(indices[i + 2]);
        const ax = Number(p[a]),
          ay = Number(p[a + 1]),
          az = Number(p[a + 2]);
        const dx = Number(p[b]) - ax,
          dy = Number(p[b + 1]) - ay,
          dz = Number(p[b + 2]) - az;
        const ex = Number(p[c]) - ax,
          ey = Number(p[c + 1]) - ay,
          ez = Number(p[c + 2]) - az;
        const det = dz * ex - dx * ez;
        if (det <= 0) continue;
        const u = ((z - az) * ex - (x - ax) * ez) / det,
          v = (dz * (x - ax) - dx * (z - az)) / det;
        if (u < 0 || v < 0 || u + v > 1) continue;
        const y = ay + u * dy + v * ey;
        if (y > h + 0.1 || (answer && y < answer.y)) continue;
        answer = {
          part: r.part,
          up: det / Math.hypot(dy * ez - dz * ey, det, dx * ey - dy * ex),
          y,
        };
      }
    }
  assert(answer);
  return answer;
}

/** @param old - Unmodified owner from the older, refused release.
 * @param fitted - Reissued grant at the same seed, pitch and grade.
 * @param detail - Each tier has a different scalar spacing. The three
 * coordinates below are the observed first defects on three independent
 * slope intervals, not hints passed to the builder. At the old midpoint
 * every shoulder sees an upward wall instead of a traversable floor. */
export function inspectStripe(old: SiteGeometry, fitted: SiteGeometry, detail: 8 | 16 | 32) {
  const [pitch, point, plane, slope, ramp] =
    detail === 8
      ? ([0.75, -9.75, -4.75, 4 / 18, "0"] as const)
      : detail === 16
        ? ([0.5, -10.5, -4.875, 5 / 24, "0"] as const)
        : ([0.375, -4.5, -5.875, 3.9 / 18, "1"] as const);
  const half = pitch / 1024;
  for (const across of [-0.336, -0.116, 0.116, 0.336]) {
    for (const s of [-3, -1, 1, 3]) {
      const along = point + s * half;
      const height = plane + s * half * slope;
      const [x, z] = detail === 32 ? [along, -13.5 + across] : [across, along];
      const prior = cut(old, x, z, height);
      const next = cut(fitted, x, z, height);
      const floor = "descent:" + ramp + ":floor";
      expect(prior.part).toBe(s === -1 ? "descent:" + ramp + ":wall" : floor);
      if (s === -1) expect(prior.up).toBeLessThan(0.75);
      expect(next.part).toBe(floor);
      expect(next.up).toBeGreaterThan(0.95);
      expect(Math.abs(next.y - height)).toBeLessThan(0.003);
    }
  }
}
