import type { V } from "../mesh";
import type { Muscle } from "./expression";
import { Face, type Side, bell, mix } from "./frame";
import type { Human } from "../parameters";

/** @param p - Resolved sculpt shared by the skin and its rig.
 * @returns Corneal centres in the character bind frame, in metres. Both
 * sockets and first-person cameras must use exactly this anatomical datum.
 * 110 is latitude on the 230 mm portrait, not a height in the world. */
export function characterEyes(p: Human) {
  const f = new Face(p),
    latitude = 110;
  const eye = (sign: Side) =>
    f.pos([f.skin(sign * f.eye, latitude)[0], latitude, cornea(f, f.eye, latitude)]);
  return { left: eye(1), right: eye(-1) };
}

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
  // Lift the temporal canthus by at most 2 mm. Taper the lift on large
  // eyes to keep the swept lid return inside the fixed orbital seam.
  const tilt = 2 * f.snout * (1 - f.orbit);
  return 110 + t * (0.58 + 4.25 * (f.p.eyeTilt - 0.5) + tilt);
}

/**
 * @param f - Neutral landmark map.
 * @param t - Signed eye abscissa divided by half width.
 * @param line - Upper or lower lid.
 * @returns Aperture height. The high point is slightly medial on the upper
 * edge and lateral below it. They meet on the same canthi.
 */
export function lashLine(f: Face, t: number, line: Side): number {
  // A relatively straight medial lower margin meets a more curved
  // outer corner. The upper lid covers the superior iris in repose.
  const arch = Math.max(0, 1 - t * t) ** (line === 1 ? 0.77 : 1.07);
  return axis(f, t) + f.opening * arch * (line === 1 ? 0.96 - 0.26 * t : -0.82 - 0.25 * t);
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
  // Raise the apex with orbital expansion, retaining the parabola used
  // by the independent gaze, blink and widening displacement equations.
  return f.skin(f.eye, 110)[2] + 7 + 5 * f.orbit - 0.42 * dx - (dx * dx) / 48 - (y - 110) ** 2 / 40;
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
  const y = edge + line * (line === 1 ? 5.5 : 6.4) * arc * v;
  const skin = f.skin(u, y);
  // The globe samples a constant 110 mm latitude. A widened skull curves
  // in by several millimetres above and below the eye. Join the wet line
  // on the globe, then invert the globe's x chart at each lid sample.
  // Otherwise the temporal half of a closed lid can cut under the iris.
  const fit = Math.min(1, 2 * f.orbit + f.snout);
  const radius = f.ring(110)[1];
  const x = mix(skin[0], (u * radius) / 70, fit * (1 - v));
  const globe = mix(Math.abs(u), (70 * Math.abs(x)) / radius, fit);
  const z0 = cornea(f, globe, y) + 1.26 + 0.85 * fit;
  // The upper crease is recessed into the orbital roof. The under-eye
  // pad bulges less strongly to avoid a second lip-like ridge.
  // A slight upper fold shelters the tear line. On the lower margin
  // taper almost flush to the cheek instead of drawing a second eye rim.
  const fold = line === 1 ? f.p.lidFold * bell(v - 0.83, 0.22) * arc : 0;
  const bulge = (line === 1 ? 0.41 : 0.13) * arc * Math.sin(Math.PI * v) - 0.47 * fold;
  // Leave clearance at the outer lid for the cornea and collarette,
  // including the longer chords of the far representation.
  const z = z0 + bulge + v * v * Math.max(-1.8 + 1.6 * fit, (skin[2] - z0) * 0.93);
  // Intrinsic pink tissue at the wet line. The crease geometry above,
  // rather than a pigment simulating contact shadows, defines the fold.
  const wet = (1 - v) ** 2 * arc;
  const cover = line === 1 ? 0.47 * v + 0.22 * bell(v - 0.72, 0.19) * f.p.lidFold : 0.11 * v;
  const retained = f.retainedOptics ? 1 - arc * cover - 0.35 * (1 - v) ** 2 - 0.29 * fold : 1;
  return {
    u,
    at: [x, y, z],
    muscle: { lid: line, orbit: t, lidWeight: 1 - v * 0.88 },
    tint: f.retainedOptics
      ? [retained + 0.045, retained * 0.9, retained * 0.94]
      : [1 + 0.045 * wet, 1 - 0.1 * wet, 1 - 0.06 * wet],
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
  // Flatten the wet rim toward a narrow seam on projecting snouts,
  // retaining enough height for rolling, smiling and lip closure.
  const volume = (0.68 + 0.68 * f.p.lipVolume + 0.25 * f.p.femininity) * (1 - 0.62 * f.snout);
  const u = t * (f.lips + 0.85 * v);
  // Two lobes flank the central notch of Cupid's bow. Underneath, one
  // broad volume catches a highlight. Fissure width is under one millimetre.
  // Only the lip corners tilt, so an asymmetric smile remains possible
  // with a neutral jaw. Both arcs still share their endpoint exactly.
  const seam =
    f.mouth -
    0.62 * bell(t, 0.22) +
    0.56 * bell(a - 0.37, 0.24) +
    0.64 * t * t +
    1.26 * f.p.asymmetry * t +
    (f.traits?.feline ?? 0) * (2.4 * bell(t, 0.24) - 1.8 * bell(a - 0.54, 0.34));
  const height = (line === 1 ? 4.34 + 1.56 * bell(a - 0.28, 0.22) : 7.55) * volume * arc ** 0.65;
  const y = seam + line * (0.32 * arc + height * v);
  const base = f.skin(u, y);
  const ridge = (line === 1 ? 1.21 : 1.81) * Math.sin(Math.PI * v);
  const z = base[2] + (volume * (3 - 2.4 * v + ridge) * arc - 0.39 * t * t) * (1 - 0.15 * v);
  // The occluded fissure is dark, while the dry outer vermilion
  // feathers back towards the facial tint without another translucent draw.
  const light =
    (line === 1 ? 0.9 : 1.15) *
    (0.52 + 0.51 * Math.sin(v * Math.PI * 0.57)) *
    (1 - 0.15 * a * a) *
    (1 + 0.045 * Math.cos(61 * t + 1.3 * v));
  return {
    u,
    at: [base[0], y, z],
    muscle: { lip: line, seal: 1 - v * 0.34 },
    tint: [light, (0.95 + 0.35 * v ** 3) * light, (1.1 + 0.21 * v ** 3) * light],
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
