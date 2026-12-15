import type { Surface, XZ } from "../contracts";
import { offset } from "./metric";

/** @param land - Local feature survey, with explicit land cuts already applied.
 * @param p - Candidate junction shared by all incident cells.
 * @param pitch - Nominal separation in metres.
 * @param relief - True for a graded residential zone.
 * @returns A small metric deflection instead of chopping every road off
 * at its first encounter with the shoreline. The sampler's signed distance
 * accounts for the *actual* land grant, lakes and setbacks for sea sand.
 * A symmetric stencil spans a block face, so a corner of a reservoir bends
 * several streets rather than kinking every single one in a new direction.
 * Never push remote underwater streets onto a bank or alter mandatory paths:
 * the final whole-road dryness test is still authoritative. */
export function contour(land: Surface, p: XZ, pitch: number, relief: boolean) {
  const sea = land.seaDistance?.(p) ?? Infinity;
  const shore = land.wetDistance(p);
  const h = pitch * 0.42;
  const drift = (sample: (q: XZ) => number, w: number) => {
    const x = sample({ x: p.x + h, z: p.z }) - sample({ x: p.x - h, z: p.z });
    const z = sample({ x: p.x, z: p.z + h }) - sample({ x: p.x, z: p.z - h });
    const r = Math.hypot(x, z);
    if (!Number.isFinite(r) || r < 0.0001) return p;
    const strength = w / Math.max(h, r);
    return { x: p.x + x * strength, z: p.z + z * strength };
  };
  const minimum = sea <= shore + 4 ? 45 : 28;
  const gap = shore - minimum;
  if (gap > -pitch * 0.65 && gap < pitch * 1.27) {
    const t = Math.min(1, Math.max(0, (pitch * 1.27 - gap) / (pitch * 1.68)));
    return drift((q) => land.wetDistance(q), pitch * 0.47 * t * t * (3 - 2 * t));
  }
  if (relief && land.urbanLiftAt) {
    const step = land.urbanLiftAt(p);
    // A crest and a hollow both prefer the gentler flanks. Sign changes
    // therefore reverse the displacement instead of shifting the entire hill.
    if (Math.abs(step) > 0.005)
      return drift(
        (q) => (land.urbanLiftAt?.(q) ?? 0) * pitch,
        -0.15 * pitch * Math.tanh(step * 1.5),
      );
  }
  return p;
}

/** @param seed - Deterministic survey addressing. @param x - Local metres.
 * @param z - Local metres. @param pitch - Metres per block.
 * @param yaw - Axis of the town. @param pivot - Address origin.
 * @returns A broad, reversible shear on each side of the protected civic
 * core. Two consecutive neighbourhoods can be oblique or parallel with a
 * short transition. Bounded amplitude keeps inverse cell lookup local. */
export function precinct(
  seed: (s: string) => number,
  x: number,
  z: number,
  pitch: number,
  yaw: number,
  pivot: XZ,
) {
  function fold(v: number, tag: string) {
    const k = Math.abs(v) / pitch;
    if (k <= 2.95) return 0;
    const phase = seed(tag + (v < 0 ? "-" : "+"));
    // Long straight blocks turn as a group, not as independent jitters.
    const u = k - 2.95;
    return Math.min(1, u * 0.48) * Math.cos(0.48 * u + phase * 6.28) * pitch * 0.6;
  }
  const east = seed("priority") > 0.5;
  return offset(
    pivot,
    yaw,
    x + fold(z, "N") * (east ? 0.42 : 1),
    z + fold(x, "E") * (east ? 1 : 0.42),
  );
}
