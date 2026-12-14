import type { V } from "../mesh";
import type { AircraftParameters } from "../parameters";

/** Trigonometric inputs throughout the drawing are signed degrees. */
export const rad = Math.PI / 180;

/** A local two-dimensional foil, carried along a sweep curve in asset metres.
 * Chord is the projection on −Z. The transverse basis is chosen separately
 * so the same section can run horizontally, vertically or along a curved tip. */
export interface Section {
  /** Lateral coordinate of the leading edge. */ readonly x: number;
  /** Leading edge height above the ground. */ readonly y: number;
  /** Forward coordinate of the leading edge. */ readonly z: number;
  /** Projected distance from nose to trailing edge. */ readonly chord: number;
  /** Nominal full thickness measured normal to the span. */ readonly thickness: number;
  /** Slope of the chord line, positive when the nose is higher. */ readonly slope: number;
  /** Maximum mean-line offset in chord lengths. */ readonly camber: number;
}

/** @param p - Validated dimensions and shape ratios.
 * @param cy - Body centre height in metres.
 * @param s - Unsigned span fraction, zero at centre and one at the tip.
 * @returns The lower plane's neutral section. Mounts use exactly this datum.
 * A crank integrates the two tangent slopes separately, keeping both
 * coordinates continuous at the elbow even if the angles change sign. */
export function wing(p: AircraftParameters, cy: number, s: number): Section {
  const x = (s * p.span) / 2,
    root = (p.rootChord * p.length) / 100,
    out = p.wingShape === "cranked" ? Math.max(0, x - (p.span * p.crankStation) / 200) : 0,
    inset = root * (1 - p.tipChord / 100);
  let setback = (x - out) * Math.tan(rad * p.sweep) + out * Math.tan(rad * p.outerSweep),
    chord = root - inset * s;
  switch (p.wingShape) {
    case "rectangular":
      chord = root;
      break;
    case "delta":
      // A common trailing station, including a finite end rib, determines
      // the leading sweep uniquely. Avoid an over-constrained angle pin.
      setback = root - chord;
      break;
    case "elliptical": {
      // Retain the requested end chord. Split the missing area fore and
      // aft of mid-chord, as opposed to cutting only the trailing edge.
      chord = root - inset * (1 - Math.sqrt(Math.max(0, 1 - s * s)));
      setback += (root - chord) / 2;
      break;
    }
    case "blended": {
      // A quadratic centre-body extension dies off with zero derivative
      // at the tip. Pull 40% of that extra root area ahead of the spar.
      const fillet = inset * s * (1 - s);
      chord -= fillet;
      setback += 0.4 * fillet;
      break;
    }
  }
  const rise = (x - out) * Math.tan(rad * p.dihedral) + out * Math.tan(rad * p.outerDihedral),
    slope = Math.tan(rad * (p.wingIncidence + s * p.wingTwist)),
    thickness = (chord * p.wingThickness) / 100;
  // Even at extreme negative dihedral reserve the whole lower half-section
  // and a pitched trailing edge above the floor. One percent of the body
  // height leaves room for the skin details. This bounds negative travel
  // on the actual craft, so a pylon sees the same limit as the foil writer.
  const floor = p.height * 0.01 + thickness / 2 + Math.max(0, slope) * chord;
  return {
    x,
    y: Math.max(floor, cy + (p.height * p.wingHeight) / 200 + rise),
    z: p.length * (0.5 - p.wingStation / 100) - setback,
    chord,
    thickness,
    slope,
    camber: p.wingCamber / 100,
  };
}

/** @param q - Neutral section.
 * @param u - Fraction of the chord measured aft from its leading edge.
 * @param face - Signed distance in half thicknesses, zero on the mean line.
 * @returns Signed height relative to the leading edge in metres. The
 * NACA four-digit open-edge thickness polynomial has y/c ≃ 0.1 at
 * u ≃ 0.3 for a 20% section, hence the factor five. Its square-root
 * nose gives a finite radius, and the residual at one leaves an end
 * face that can actually catch light. Superimpose a parabolic mean line
 * (4u(1−u) peaks at one) and a linear incidence term. */
export function ordinate(q: Section, u: number, face: number): number {
  const half =
    5 *
    q.thickness *
    (0.2969 * Math.sqrt(u) + u * (-0.126 + u * (-0.3516 + u * (0.2843 - 0.1015 * u))));
  return q.chord * u * (4 * q.camber * (1 - u) - q.slope) + face * half;
}

/** @param p - Validated aircraft controls.
 * @param cy - Body centre height above ground in metres.
 * @param s - Span fraction in [0,1] on the unsigned side.
 * @param u - Fraction of projected chord from the leading edge.
 * @param face - Minus one for underside, one for upper skin, zero for camber.
 * @returns A neutral mounting point in asset metres. Reflect X for the other side. */
export function wingPoint(p: AircraftParameters, cy: number, s: number, u: number, face = 0): V {
  const q = wing(p, cy, s);
  return [q.x, q.y + ordinate(q, u, face), q.z - q.chord * u];
}
