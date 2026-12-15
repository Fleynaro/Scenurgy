/** Compact, permanent circus. All lengths are metres, +Y up and +Z toward the street. */
export interface CircusLayout {
  /** Major exterior diameter, including the wall but not the entrance canopy. */
  readonly width: number;
  /** Street-to-service-side diameter, including the wall. */
  readonly depth: number;
  /** Height of the drum above the continuous plinth. */
  readonly eaves: number;
  /** Vertical rise from the drum to the roof crown. */
  readonly rise: number;
  /** 0 gives a conic shoulder, 1 gives a rounder shell. */
  readonly dome: number;
  /** Maximum horizontal radius of the raised roof crown, relative to the drum. */
  readonly lantern: number;
  /** Entry portal width in metres on the +Z side. */
  readonly doors: number;
}
export type VenuePoint = readonly [x: number, y: number, z: number];
export type VenueLevel = 0 | 1 | 2;

/** @param plan - Validated structural inventory. @param t - Radians clockwise
 * from the front public entry. @param radius - Fraction of the exterior radii.
 * @param y - Datum in metres. Elliptical frontages share the same vertices
 * between the roof, wall and seating; scaling X/Z does not warp the vertical rim. */
export function ringPoint(plan: CircusLayout, t: number, radius: number, y: number): VenuePoint {
  return [Math.sin(t) * plan.width * radius / 2, y, Math.cos(t) * plan.depth * radius / 2];
}

/** @param plan - Envelope controls. @param r - Radius fraction from crown to
 * fixed rim. Blend a straight line into a spherical section, not an unconstrained
 * Bézier: both endpoints agree so no tier can alter footprint or total height. */
export function roofAt(plan: CircusLayout, r: number): number {
  return plan.eaves + plan.rise * ((1 - plan.dome) * (1 - r) +
    plan.dome * Math.sqrt(Math.max(0, 1 - r * r)));
}

/** @param lod - Native distance. @param high - Allowed close-up geometry tier.
 * Multiples of twelve preserve the same entry/axis stations at every tier.
 * The gallery estimates at most 48 × 6 × 2 sloping roof triangles at Near. */
export function radialPanels(lod: VenueLevel, high: boolean): number {
  return lod === 2 ? 12 : lod === 1 ? 24 : high ? 48 : 36;
}

/** @param p - Envelope. @returns Inclusive placement box after the 2.8 m public
 * entrance canopy and 1.2 m rear utility landing. Reserve access separately. */
export function circusEnvelope(p: CircusLayout) {
  return { width: p.width, depth: p.depth + 4, front: p.depth / 2 + 2.8,
    rear: -p.depth / 2 - 1.2, height: roofAt(p, p.lantern) + 0.8 };
}
