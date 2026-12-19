import type { Vec3 } from "@scenurgy/contracts";
import { expect } from "vitest";
import type { Draw } from "./starship-probes";

/** Optical check in the generated metres frame, independent of render batching.
 * A screen whose centre is hidden by a stale authoring panel must not be accepted. */
export function checkDisplaySightlines(all: readonly Draw[], eye: Vec3) {
  const sub = (a: Vec3, b: Vec3): Vec3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
  const cross = (a: Vec3, b: Vec3): Vec3 => [
    a[1] * b[2] - a[2] * b[1],
    a[2] * b[0] - a[0] * b[2],
    a[0] * b[1] - a[1] * b[0],
  ];
  const dot = (a: Vec3, b: Vec3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
  const point = (d: Draw, i: number): Vec3 => {
    const j = 3 * d.mesh.indices[i]!;
    return [d.mesh.positions[j]!, d.mesh.positions[j + 1]!, d.mesh.positions[j + 2]!];
  };
  for (const screen of all.filter((d) => d.part.startsWith("live.screen."))) {
    const p = Array.from({ length: screen.range.indexCount }, (_, i) =>
      point(screen, screen.range.firstIndex + i),
    );
    const center = p.reduce<Vec3>(
      (a, b) => [a[0] + b[0] / p.length, a[1] + b[1] / p.length, a[2] + b[2] / p.length],
      [0, 0, 0],
    );
    const dir = sub(center, eye);
    let first = "",
      limit = 0.998;
    for (const d of all) {
      if (d.part === screen.part || d.appearance.endsWith(".glass")) continue;
      for (let i = d.range.firstIndex; i < d.range.firstIndex + d.range.indexCount; i += 3) {
        const a = point(d, i),
          ab = sub(point(d, i + 1), a),
          ac = sub(point(d, i + 2), a);
        const h = cross(dir, ac),
          det = dot(ab, h);
        if (Math.abs(det) < 1e-10) continue;
        const s = sub(eye, a),
          u = dot(s, h) / det;
        if (u < 0 || u > 1) continue;
        const q = cross(s, ab),
          v = dot(dir, q) / det;
        if (v < 0 || u + v > 1) continue;
        const t = dot(ac, q) / det;
        if (t > 0.008 && t < limit) {
          first = d.part;
          limit = t;
        }
      }
    }
    expect(first, `${screen.part} hidden by ${first} at ${limit.toFixed(3)} of eye ray`).toBe("");
  }
}
