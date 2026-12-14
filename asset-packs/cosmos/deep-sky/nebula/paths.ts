import { cosmosHash } from "../../geometry";
import type { CosmosVec3 } from "../../geometry";
import { turn } from "../optics";
import type { nebula } from "./parameters";

/** Field generation depends only on these admitted control values. */
type Recipe = ReturnType<typeof nebula.read>;

/** A filament's persistent spatial address and local arc. Create the basis once, not
 * per particle. Local coordinates are fractions of the reference radius, not pixels. */
export interface Filament {
  /** Stable owner independent of sampling budget. */ readonly part: string;
  /** Longitudinal phase of the arc at the filament midpoint, radians. */ readonly phase: number;
  /** Unit right ascension tangent, perpendicular to v. */ readonly u: CosmosVec3;
  /** Unit declination tangent, perpendicular to u. */ readonly v: CosmosVec3;
  /** Radial offset from an evacuated centre. */ readonly offset: number;
}

/** @param p - Admitted recipe. @returns Isotropic seeded great-circle frames for
 * curved filaments. The normal's Y component is uniform in [-1,1] for equal area;
 * choosing a uniform latitude instead would cause spurious polar concentrations.
 */
export function frames(p: Recipe): Filament[] {
  return Array.from({ length: p.filaments }, (_, i) => {
    const angle = turn * cosmosHash(p.seed, i, 201);
    const y = 2 * cosmosHash(p.seed, i, 202) - 1;
    const c = Math.cos(angle),
      s = Math.sin(angle);
    return {
      part: "filament-" + String(i + 1),
      phase: turn * cosmosHash(p.seed, i, 203),
      u: [-s, 0, c],
      v: [c * y, -Math.sqrt(1 - y * y), s * y],
      offset: cosmosHash(p.seed, i, 204),
    };
  });
}

/** @param p - Admitted recipe. @param frame - Persistent filament frame.
 * @param t - Longitudinal coordinate in [-1,1]. @param cloud - Scattered kernel sample.
 * @returns Local position in reference radii. Fold the radial seed rays onto displaced
 * arcs; hollow shells wrap the same arcs around an approximately common shock front,
 * while a bipolar outflow tapers to a central waist. No hydrodynamics are inferred.
 */
export function path(p: Recipe, frame: Filament, t: number, cloud: CosmosVec3): CosmosVec3 {
  const shell = p.morphology === "supernova-remnant";
  const lobes = p.morphology === "planetary";
  const arc = frame.phase + t * (shell ? 1.48 : 0.87);
  const c = Math.cos(arc),
    s = Math.sin(arc);
  const dx = frame.u[0] * c + frame.v[0] * s,
    dy = frame.u[1] * c + frame.v[1] * s,
    dz = frame.u[2] * c + frame.v[2] * s;
  // Cavity expels gas without moving the nucleus. Shock fronts share a thin
  // outer envelope, whereas molecular filaments occupy a wide range of depths.
  const radius = (shell ? 0.9 : 0.73) * (p.cavity + (1 - p.cavity) * frame.offset);
  const spread = shell ? 0.035 + p.thickness * 0.16 : lobes ? 0.08 : 0.46;
  const x = dx * radius + cloud[0] * spread,
    y = dy * radius + cloud[1] * spread,
    z = dz * radius + cloud[2] * spread;
  // Different frequencies avoid bilateral tiling; sampling in XYZ keeps the
  // perturbation continuous at the angular seam and across neighbouring arcs.
  const frequency = p.folds;
  const fold = (a: number, b: number) =>
    Math.sin(frequency * a + 1.7 * Math.cos(3 * b)) +
    0.36 * Math.sin(2.9 * frequency * b + a) +
    0.12 * Math.cos(7.3 * frequency * a - 2 * b);
  const strength = p.turbulence * (shell ? 0.061 : 0.119);
  const u = x + strength * fold(y, z),
    v = y + strength * fold(z, x),
    w = z + strength * fold(x, y);
  // Polar extension conserves a recognizable waist. The floor is an artistic
  // minimum opening angle, not a clipping plane or an inferred launch speed.
  const waist = lobes ? 1 - p.bipolarity * (0.9 - Math.min(0.82, Math.abs(v) * 1.42)) : 1;
  const polar = v * (1 + p.bipolarity * 0.69);
  return [u * waist + polar * p.shear * 0.53, polar, w * waist * p.axisRatio];
}
