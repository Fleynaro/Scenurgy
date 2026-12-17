import type { GroundBearing, XZ } from "../contracts";
import { boundsOf } from "../core/geometry";
import { PITCH, type LandSurface } from "./fields";

const MAX_CELLS = 4096;
const EPSILON = 1e-8;

function side(a: XZ, b: XZ, p: XZ): number {
  return (b.x - a.x) * (p.z - a.z) - (b.z - a.z) * (p.x - a.x);
}

function clip(subject: readonly XZ[], edgeA: XZ, edgeB: XZ, sign: number): XZ[] {
  const result: XZ[] = [];
  let a = subject.at(-1);
  if (!a) return result;
  for (const b of subject) {
    const av = side(edgeA, edgeB, a) * sign;
    const bv = side(edgeA, edgeB, b) * sign;
    const ai = av >= -EPSILON;
    const bi = bv >= -EPSILON;
    if (ai !== bi) {
      const f = av / (av - bv);
      result.push({ x: a.x + f * (b.x - a.x), z: a.z + f * (b.z - a.z) });
    }
    if (bi) result.push(b);
    a = b;
  }
  return result;
}

/** Measure the actual piecewise-affine ground under a convex bearing.
 * A pond or hump may lie entirely inside a slab. It would be missed by
 * edges, diagonals, and center samples. Extrema can only be at vertices of
 * the clipped native terrain faces, including interior lattice knots.
 * With an affine plane supplied, the same extrema bound signed residuals. */
export function surveyBearing(
  surface: LandSurface,
  footprint: readonly XZ[],
  planeAt?: (p: XZ) => number,
): GroundBearing | undefined {
  const first = footprint[0];
  if (!first || footprint.length < 3 || footprint.length > 16) return undefined;
  let area = 0;
  for (let i = 1; i + 1 < footprint.length; ++i) {
    const a = footprint[i];
    const b = footprint[i + 1];
    if (a && b) area += side(first, a, b);
  }
  if (Math.abs(area) < EPSILON) return undefined;
  const sign = Math.sign(area);
  const bounds = boundsOf(footprint);
  const x0 = Math.floor(bounds.min.x / PITCH) * PITCH;
  const z0 = Math.floor(bounds.min.z / PITCH) * PITCH;
  const nx = Math.ceil((bounds.max.x - x0) / PITCH);
  const nz = Math.ceil((bounds.max.z - z0) / PITCH);
  if (nx * nz > MAX_CELLS) return undefined;
  // Towns grade entire blocks to a common metre datum. If *every* knot
  // under this bounding rectangle agrees, each affine triangle also agrees
  // exactly, so all clipped points have this same elevation. Never use
  // corners alone, nor this shortcut where an excavation overrides the bed.
  if (!planeAt && !surface.works.length) {
    const y = surface.knot(x0, z0).y;
    let level = true;
    for (let iz = 0; level && iz <= nz; ++iz)
      for (let ix = 0; ix <= nx; ++ix)
        if (surface.knot(x0 + ix * PITCH, z0 + iz * PITCH).y !== y) {
          level = false;
          break;
        }
    if (level) return { min: y, max: y };
  }
  let min = Infinity;
  let max = -Infinity;
  function scan(a: XZ, b: XZ, c: XZ): void {
    let covered = [a, b, c];
    let before = footprint.at(-1);
    if (!before) return;
    for (const point of footprint) {
      covered = clip(covered, before, point, sign);
      if (!covered.length) return;
      before = point;
    }
    for (const point of covered) {
      const h = surface.groundAt(point) - (planeAt?.(point) ?? 0);
      min = Math.min(min, h);
      max = Math.max(max, h);
    }
  }
  for (let iz = 0; iz < nz; ++iz)
    for (let ix = 0; ix < nx; ++ix) {
      const x = x0 + ix * PITCH;
      const z = z0 + iz * PITCH;
      const a = { x, z };
      const b = { x, z: z + PITCH };
      const c = { x: x + PITCH, z };
      const d = { x: x + PITCH, z: z + PITCH };
      scan(a, b, c);
      scan(c, b, d);
    }
  return Number.isFinite(min) && Number.isFinite(max) ? { min, max } : undefined;
}
