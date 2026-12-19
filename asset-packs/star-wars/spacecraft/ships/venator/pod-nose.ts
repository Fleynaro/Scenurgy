import type { Vec3 } from "@scenurgy/contracts";
import { pairedBridgeDatum } from "./mounts";

/** Open contour ordered from the outboard cheek to the inboard cheek of
 * the positive-half upper head, in nominal 1,000 m hull coordinates. */
export type PodRim = readonly Vec3[];

/** A sculpted horizontal course uses the same aft-side registration as
 * the original hull. Only the nose ahead of the joining plane changes. */
export interface PodNoseStation {
  /** Elevation above the ship drawing origin. */ readonly y: number;
  /** Transverse datum of this upper head. */ readonly x: number;
  /** Half width of the retained cheek. */ readonly cheek: number;
  /** Fore–aft seam on both cheeks, joined by adjacent armour courses. */ readonly join: number;
  /** Leading tip of this layer, toward +Z. */ readonly tip: number;
  /** Width of the capsule as a proportion of the adjoining cheek. Omit
   * for the full optical capsule; the lower forward turn narrows further. */
  readonly radiusRatio?: number;
}

/** @param y - Elevation of the opening, sill or header in drawing metres.
 * @param x - Positive pod datum, translated by the hull writer.
 * @param cheek - Half width of the adjacent uninterrupted hull cheek.
 * @param tip - End of the rounded forward band.
 * @returns A real front course, sharing the side-window reveal end with the
 * already installed pressure shell. The trapezoidal window panes never move. */
export function visorNose(y: number, x: number, cheek: number, tip: number): PodNoseStation {
  return { y, x, cheek, join: pairedBridgeDatum.openingAftZ, tip };
}

/** @param station - A pose in the measured upper-head drawing.
 * @param lod - Resident near/mid model detail.
 * @returns A rounded wraparound forehead/open sill, not a chamfered rectangle.
 * The outside cheek feeds a cubic shoulder whose two end derivatives run
 * along +Z. It meets a half-ellipse with the same tangent; its last station
 * has a transverse tangent at the symmetry plane. Mirroring this half adds
 * no apex seam and preserves the mechanical outside datums.
 */
export function roundedPodRim(station: PodNoseStation, lod: number): PodRim {
  const { y, x, cheek, join, tip } = station;
  // Make the oval band a distinct recessed head inside its thicker shoulder.
  // 52% of the old half width gives a 16.1 m head around the 14.5 m
  // visor (plus its recessed shoulders). The forebody is deliberately a
  // distinct capsule, not a 31 m block with barely softened corners.
  const radius = cheek * (station.radiusRatio ?? 0.52);
  const rise = tip - join;
  if (!(rise > 0) || !(radius > 0)) throw new RangeError("Invalid Venator upper-cap loft");
  const shoulderRun = Math.min(1.42, 0.28 * rise);
  const frontRake = rise - shoulderRun;
  const shoulderZ = join + shoulderRun;
  const curve = lod === 0 ? 20 : 10,
    shoulder = lod === 0 ? 5 : 3;
  const point = (r: number, z: number): Vec3 => [x + r, y, z];
  const half: Vec3[] = [point(cheek, join)];
  for (let j = 1; j <= shoulder; j++) {
    const t = j / shoulder,
      u = 1 - t;
    // Cubic Bézier with the endpoints' x repeated (longitudinal derivatives)
    // and symmetric handles shorter than half the allotted shoulder run.
    const blend = t * t * (3 - 2 * t);
    const offset = cheek + (radius - cheek) * blend;
    const z = join + shoulderRun * (3 * u * u * t * 0.34 + 3 * u * t * t * 0.66 + t * t * t);
    half.push(point(offset, z));
  }
  for (let j = 1; j <= curve; j++) {
    const a = (Math.PI * j) / (2 * curve);
    half.push(point(j === curve ? 0 : radius * Math.cos(a), shoulderZ + frontRake * Math.sin(a)));
  }
  return [
    ...half,
    ...half
      .slice(0, -1)
      .reverse()
      .map(([xx, yy, z]): Vec3 => [2 * x - xx, yy, z]),
  ];
}

/** @param a - One endpoint in nominal drawing metres.
 * @param b - The next endpoint. @param t - Difference fraction in [0,1].
 * @returns A point strictly on the authored edge. */
export function rimMix(a: Vec3, b: Vec3, t: number): Vec3 {
  return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
}

/** @param path - Ordered mouth contour from outward to inward pod flank.
 * @returns Cumulative arclength normalized to [0,1], keeping every existing
 * corner. A common subdivision of two paths shares both sets of edges:
 * no T-junction covers a curved pane with a straight chord. */
function stops(path: PodRim) {
  let total = 0;
  const knots = [0];
  for (let i = 1; i < path.length; i++) {
    const a = path[i - 1]!,
      b = path[i]!;
    total += Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
    knots.push(total);
  }
  return knots.map((knot) => knot / total);
}

/** @param path - Contour in nominal ship drawing metres.
 * @param knots - Matching normalized stations. @param s - Common fraction.
 * @returns The exact point on one of the source edges, never an extrapolation. */
function at(path: PodRim, knots: readonly number[], s: number): Vec3 {
  const i = knots.findIndex((knot) => knot >= s);
  if (i <= 0) return s <= 0 ? path[0]! : path[path.length - 1]!;
  const a = knots[i - 1]!,
    b = knots[i]!;
  return rimMix(path[i - 1]!, path[i]!, (s - a) / (b - a));
}

type RimFace = readonly [Vec3, Vec3, Vec3, Vec3];
/** @param a - Lower/outboard course, with independent native vertices.
 * @param b - Upper/inboard course to join.
 * @param direct - Both profiles were sampled at the very same analytic stations.
 * @returns Ruled facets with corresponding edges. Arclength union is needed
 * where the glazed pressure contour has separate corners, not between two
 * neighbouring layers sampled on the same ellipse and shoulder. */
export function joinPodRims(a: PodRim, b: PodRim, direct = false): RimFace[] {
  const faces: RimFace[] = [];
  if (direct && a.length === b.length) {
    for (let j = 1; j < a.length; j++) faces.push([a[j - 1]!, a[j]!, b[j]!, b[j - 1]!]);
    return faces;
  }
  const along = stops(a),
    across = stops(b);
  const cuts = [...new Set([...along, ...across])].sort((x, y) => x - y);
  for (let j = 1; j < cuts.length; j++) {
    const s = cuts[j - 1]!,
      t = cuts[j]!;
    if (t - s > 1e-10)
      faces.push([at(a, along, s), at(a, along, t), at(b, across, t), at(b, across, s)]);
  }
  return faces;
}

/** @param outer - Curve of the exterior forward rim.
 * @param inner - Exact pressure-visor outline, with the same endpoint order.
 * @returns Triangles filling the metal between the two curves. Tessellate
 * the actual horizontal polygon (one section is slightly above the other).
 * Matching normalized arcs by quads alone can fold the steep cheek where
 * the new shoulder turns earlier than the inner glass. Ear clipping there
 * keeps a true non-self-intersecting cap with both boundaries untouched. */
export function visorFairingFaces(outer: PodRim, inner: PodRim): (readonly [Vec3, Vec3, Vec3])[] {
  const ring = [...outer, ...inner.slice().reverse()];
  const signed = ring.reduce((sum, a, i) => {
    const b = ring[(i + 1) % ring.length]!;
    return sum + a[0] * b[2] - b[0] * a[2];
  }, 0);
  const orient = Math.sign(signed);
  const epsilon = 1e-8; // Square metres in the reference-scale XZ plane.
  const sides = (a: Vec3, b: Vec3, c: Vec3) =>
    orient * ((b[0] - a[0]) * (c[2] - a[2]) - (c[0] - a[0]) * (b[2] - a[2]));
  const faces: (readonly [Vec3, Vec3, Vec3])[] = [];
  while (ring.length > 3) {
    const ear = ring.findIndex((b, j) => {
      const a = ring[(j + ring.length - 1) % ring.length]!,
        c = ring[(j + 1) % ring.length]!;
      if (sides(a, b, c) <= epsilon) return false;
      return !ring.some(
        (p) =>
          p !== a &&
          p !== b &&
          p !== c &&
          sides(a, b, p) >= -epsilon &&
          sides(b, c, p) >= -epsilon &&
          sides(c, a, p) >= -epsilon,
      );
    });
    if (ear < 0) throw new RangeError("Folded Venator visor fairing");
    faces.push([
      ring[(ear + ring.length - 1) % ring.length]!,
      ring[ear]!,
      ring[(ear + 1) % ring.length]!,
    ]);
    ring.splice(ear, 1);
  }
  faces.push([ring[0]!, ring[1]!, ring[2]!]);
  return faces;
}
