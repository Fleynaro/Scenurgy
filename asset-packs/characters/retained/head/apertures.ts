import type { V } from "../../human/mesh";
import type { Muscle } from "./expression";
import { type Face, type Side, bell } from "./frame";

/** 0 denotes the centred mouth. Each eye uses its own anatomical sign. */
export type Opening = 0 | Side;

/** The inner and outer rings are shared by the face and the insert.
 * Keeping the exact same calculation at both seams permits index welding.
 */
export interface Border {
  /** Signed reference chart position. */ readonly u: number;
  /** Sculpt point, before the whole-character transform. */ readonly at: V;
  /** Corresponding deformation fields. */ readonly muscle: Muscle;
  /** Linear local shading relative to the selected material. */ readonly tint: V;
}

/**
 * @param f - Neutral landmark map.
 * @param t - Angular abscissa, -1 medial to +1 lateral.
 * @returns Height of the tilted line connecting the two eye corners.
 */
export function axis(f: Face, t: number): number {
  return 110 + t * (0.5 + 3 * (f.p.eyeTilt - 0.5));
}

/**
 * @param f - Neutral landmark map.
 * @param t - Signed eye abscissa divided by half width.
 * @param line - Upper or lower lid.
 * @returns Aperture height. The high point is slightly medial on the upper
 * edge and lateral below it. They meet on the same canthi.
 */
export function lashLine(f: Face, t: number, line: Side): number {
  const arch = Math.max(0, 1 - t * t) ** 0.79;
  return axis(f, t) + f.opening * arch * (line === 1 ? 0.88 - 0.25 * t : -0.93 - 0.13 * t);
}

/**
 * @param f - Neutral landmark map.
 * @param u - Positive chart abscissa on either side.
 * @param y - Height in the portrait.
 * @returns Visible corneal cap in millimetres. A tilted paraboloid is used
 * as a local patch, matching the skull tangent at the eyeball centre. Its
 * shallow edge depth leaves room for the fold over the eye.
 */
export function cornea(f: Face, u: number, y: number): number {
  const dx = u - f.eye;
  return f.skin(f.eye, 110)[2] + 8.5 - 0.42 * dx - (dx * dx) / 48 - (y - 110) ** 2 / 40;
}

/**
 * @param f - Neutral landmarks.
 * @param side - Anatomical side.
 * @param line - +1 upper, -1 lower eyelid.
 * @param t - Signed abscissa across the almond.
 * @param v - Fraction from lash line to orbital skin.
 * @returns A strip with a convex rim and upper creasing. At the canthi
 * both lines share the same small radial extension to close the corners.
 */
function eyelid(f: Face, side: Side, line: Side, t: number, v: number): Border {
  const edge = lashLine(f, t, line),
    arc = Math.sqrt(Math.max(0, 1 - t * t));
  const u0 = f.eye + t * f.eyeRadius,
    u = side * (u0 + 1.1 * t * v);
  const y = edge + line * (line === 1 ? 5.4 : 5.9) * arc * v;
  const skin = f.skin(u, y);
  const z0 = cornea(f, Math.abs(u), y) + 1.46;
  // The upper crease is recessed into the orbital roof. The under-eye
  // pad bulges less strongly to avoid a second lip-like ridge.
  const bulge = (line === 1 ? 0.94 : 0.62) * arc * Math.sin(Math.PI * v);
  const z = z0 + bulge + v * v * Math.max(-0.36, (skin[2] - z0) * 0.73);
  const occlusion = 1 - arc * (line === 1 ? 0.24 : 0.11) * v - 0.18 * (1 - v);
  return {
    u,
    at: [skin[0], y, z],
    muscle: { lid: line, orbit: t, lidWeight: 1 - v * 0.88 },
    tint: [occlusion + 0.055, occlusion, occlusion * 0.97],
  };
}

/**
 * @param f - Neutral landmarks.
 * @param line - Upper or lower vermilion.
 * @param t - Signed abscissa from anatomical right to left.
 * @param v - Wet inner edge to skin boundary, in [0,1].
 * @returns Contoured lip surface. Both corners converge to a horizontal
 * segment of finite length so the two radial ends need no zero-area faces.
 */
function vermilion(f: Face, line: Side, t: number, v: number): Border {
  const a = Math.abs(t),
    arc = Math.max(0, 1 - t * t);
  const volume = 0.64 + 0.6 * f.p.lipVolume + 0.16 * f.p.femininity;
  const u = t * (f.lips + 0.85 * v);
  // Two lobes flank the central notch of Cupid's bow. Underneath, one
  // broad volume catches a highlight. Fissure width is under one millimetre.
  const seam = f.mouth - 0.54 * bell(t, 0.24) + 0.51 * bell(a - 0.43, 0.22) + 1.15 * t * t;
  const height = (line === 1 ? 4.15 + 1.55 * bell(a - 0.28, 0.22) : 6.6) * volume * arc ** 0.8;
  const y = seam + line * (0.48 * arc + height * v);
  const base = f.skin(u, y);
  const ridge = (line === 1 ? 1.82 : 2.2) * Math.sin(Math.PI * v);
  const z = base[2] + (volume * (3 - 2.4 * v + ridge) * arc - 0.8 * t * t) * (1 - 0.15 * v);
  const light =
    (line === 1 ? 0.93 : 1.18) * (0.57 + 0.43 * Math.sin(v * Math.PI * 0.77)) * (1 - 0.31 * a * a);
  return {
    u,
    at: [base[0], y, z],
    muscle: { lip: line, seal: 1 - v * 0.34 },
    tint: [light, 0.91 * light, 0.94 * light],
  };
}

/** @param f - Neutral landmark map. @param opening - Centred mouth or one
 * orbital side. @param line - Sign of lip/lid. @param t - Signed normalized
 * horizontal distance. @param v - Inner-to-outer distance in the insert.
 * @returns A reproducible boundary for independent components.
 */
export function border(f: Face, opening: Opening, line: Side, t: number, v: number): Border {
  return opening === 0 ? vermilion(f, line, t, v) : eyelid(f, opening, line, t, v);
}
