import { headHeight, type Human } from "../parameters";
import type { V } from "../../human/mesh";

/** Detail indices always address the provider's near, medium and far recipes. */
export type Level = 0 | 1 | 2;
/** +X is anatomical left, including all motion and material labels. */
export type Side = -1 | 1;
/** Sagittal station in sculpt millimetres, measured upwards from the chin. */
type Section = readonly [y: number, radius: number, front: number, back: number, side: number];

/**
 * Adult sculpt in a 230 mm frame. These artistic sections define the chin pad,
 * mandibular angle, zygomatic arch, temple, parietal dome and crown, in order.
 * The last column places the point of maximum breadth in depth. A low chin is
 * well ahead of the neck, the vault extends behind it. The slightly rounded
 * end rings keep tangent estimates finite. Separate caps close both ends.
 */
const sections: readonly Section[] = [
  [0, 4, 66, 58, 62],
  [2, 17, 76, 43, 61],
  [6, 28, 82, 30, 57],
  [14, 40, 86, 12, 48],
  [24, 50, 84, -5, 35],
  [35, 56, 86, -24, 22],
  [48, 60, 88, -42, 9],
  [62, 63, 87, -62, -1],
  [76, 66, 85, -80, -5],
  [92, 70, 84, -92, -7],
  [105, 70, 83, -98, -8],
  [115, 69, 83, -101, -9],
  [129, 69, 86, -102, -9],
  [145, 71, 87, -101, -10],
  [163, 73, 85, -97, -10],
  [181, 71, 80, -90, -9],
  [198, 64, 70, -80, -8],
  [212, 51, 54, -65, -7],
  [222, 35, 34, -46, -6],
  [228, 18, 14, -26, -6],
  [230, 3, -2, -10, -6],
];

/** @param x - Signed distance from a landmark. @param width - E-folding
 * distance. @returns Symmetric bell with unit height, independent of units.
 */
export function bell(x: number, width: number): number {
  return Math.exp(-((x / width) ** 2));
}

/** @param x - Interpolation parameter. @returns Cubic unit ramp with both
 * end slopes zero. This suppresses hard normal changes at mask boundaries.
 */
export function ramp(x: number): number {
  const t = Math.min(1, Math.max(0, x));
  return t * t * (3 - 2 * t);
}

/** @param a - Initial value. @param b - Target value. @param t - Target
 * fraction. @returns Scalar affine interpolation.
 */
export function mix(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

/** @param a - Initial point. @param b - Target point. @param t - Target
 * fraction. @returns Point on the straight segment in the source units.
 */
export function between(a: V, b: V, t: number): V {
  return [mix(a[0], b[0], t), mix(a[1], b[1], t), mix(a[2], b[2], t)];
}

/** @param i - Station index from an interval search. @returns A valid
 * station. Repeat end controls so the spline cannot read outside its domain.
 */
function section(i: number): Section {
  const s = sections[Math.min(sections.length - 1, Math.max(0, i))];
  if (!s) throw new RangeError("Missing skull profile");
  return s;
}

/**
 * @param y - Height above chin in the canonical 0–230 mm interval.
 * @returns Interpolated ring. Hermite tangents are secants across neighbouring
 * stations divided by their real distances. Treating samples as equidistant
 * would produce protrusions near the closely spaced crown and chin rings.
 */
function interpolate(y: number): Section {
  let i = 0;
  while (i + 2 < sections.length && section(i + 1)[0] < y) i++;
  const a = section(i - 1),
    b = section(i),
    c = section(i + 1),
    d = section(i + 2);
  const span = c[0] - b[0],
    t = (y - b[0]) / span;
  /** @param k - Non-height column. @returns Height-corrected cubic ordinate. */
  function at(k: 1 | 2 | 3 | 4): number {
    const m0 = (span * (c[k] - a[k])) / (c[0] - a[0]);
    const m1 = (span * (d[k] - b[k])) / (d[0] - b[0]);
    return mix(b[k], c[k], ramp(t)) + t * (1 - t) * (m0 * (1 - t) - m1 * t);
  }
  return [y, at(1), at(2), at(3), at(4)];
}

/** Common landmark map for one build. No global cache or scene state. All
 * internal distances are sculpt millimetres. Convert once when emitting.
 */
export class Face {
  /** Metres per sculpt millimetre. */ readonly k: number;
  /** Uniform forward-axis scale. */ readonly depth: number;
  /** Lateral orbital centre on the reference 70 mm half-face. */ readonly eye: number;
  /** Eye aperture half-width on that same chart. */ readonly eyeRadius: number;
  /** Eye aperture half-height. */ readonly opening: number;
  /** Resting mouth fissure height. */ readonly mouth: number;
  /** Resting mouth half-width on the chart. */ readonly lips: number;
  /** Height of the nasal apex. */ readonly tip: number;
  /** Width scale of the alae. */ readonly nose: number;
  /** Resting eyebrow centre height. */ readonly brow: number;
  /** Cache the small set of horizontal rings reused in this invocation. */
  private readonly rings = new Map<number, Section>();

  /**
   * @param p - Validated adult dimensions. Limits keep the eyes inside their
   * respective orbital patches and the mouth below the nose even at extremes.
   */
  constructor(readonly p: Human) {
    this.k = headHeight(p) / 230;
    this.depth = 0.9 + 0.2 * p.faceDepth;
    this.eye = 29.4 + 5.2 * p.eyeSpacing;
    this.eyeRadius = 12.1 + 3.4 * p.eyeSize + 0.6 * p.femininity;
    this.opening = 3.3 + 2.9 * p.eyeOpening + 0.48 * p.femininity;
    this.mouth = 38.5 + 7 * p.mouthHeight;
    this.lips = 23 + 8 * p.mouthWidth;
    this.tip = 79 - 10 * p.noseLength;
    this.nose = 0.86 + 0.34 * p.noseWidth - 0.07 * p.femininity;
    this.brow = 124 + 9 * p.browHeight + 2 * p.femininity;
  }

  /** @param v - Sculpt displacement. @returns Asset-space metre vector. */
  delta(v: V): V {
    return [this.k * v[0], this.k * v[1], this.k * this.depth * v[2]];
  }

  /** @param v - Local point including any groom extension. @returns Position
   * in the character's frame. Chin length raises or lowers the lower face
   * while pinning the whole-body height and the mandible's lowest point.
   */
  pos(v: V): V {
    const [x, y, z] = v;
    const chin = (this.p.chinLength - 0.5) * 11 * ramp(y / 38) * ramp((95 - y) / 53);
    return [this.k * x, this.p.height + this.k * (y + chin - 230), this.k * this.depth * z];
  }

  /** @param y - Canonical height. @returns Sagittal ring with independent
   * crown width, mandibular breadth, cheek mass and chin projection.
   */
  ring(y: number): Section {
    const cached = this.rings.get(y);
    if (cached) return cached;
    const p = this.p,
      [, w, front, back, side] = interpolate(y);
    // Keep each morph local. Spreading a square jaw to the scalp would make
    // the eye spacing and hairstyle accidentally depend on chin settings.
    const jaw =
      (0.18 * (p.jawWidth - 0.5) + 0.095 * (0.5 - p.femininity) + 0.035 * p.muscle) *
      bell(y - 39, 27);
    const chin = (0.24 * (p.chinWidth - 0.5) + 0.13 * (0.5 - p.femininity)) * bell(y - 12, 14);
    const mass = 0.085 * (p.fat - 0.35) * bell(y - 56, 43);
    const radius = w * (0.91 + 0.18 * p.faceWidth + jaw + chin + mass);
    const profile =
      front +
      (p.chinProjection - 0.5) * 12 * bell(y - 14, 13) +
      (0.5 - p.femininity) * 5 * bell(y - 148, 26);
    const s: Section = [y, radius, profile, back, side];
    // Store repeated latitudes, bound scratch space for irregular hair paths.
    if (this.rings.size < 256) this.rings.set(y, s);
    return s;
  }

  /** @param u - Horizontal chart coordinate, -70 to +70 at the temples.
   * @param y - Sculpt height. @returns Depth added to the frontal shell.
   * The opposing lobes represent tangent planes seen in a neutral adult
   * portrait. They do not bake lighting into the geometry.
   */
  relief(u: number, y: number): number {
    const x = Math.abs(u),
      p = this.p;
    const orbital = x - this.eye;
    // A supraorbital ridge, hollow temples, fat pads and a shallow trough
    // below the eye break the spherical outline at three-quarter views.
    const socket =
      -6.7 * bell(orbital, 17) * bell(y - 111, 11) +
      (4.8 - 2.6 * p.femininity) * bell(orbital, 23) * bell(y - 128 + 0.15 * orbital, 8) -
      3.1 * bell(x - 59, 12) * bell(y - 125, 15);
    const cheek =
      (1.6 + 5 * p.cheekbones) * bell(x - 42, 17) * bell(y - 92, 15) +
      (9 * (p.cheeks - 0.5) + 5 * (p.fat - 0.35)) * bell(x - 45, 22) * bell(y - 63, 24) -
      (0.35 + 1.5 * p.maturity) * bell(orbital, 18) * bell(y - 99 - 0.13 * orbital, 4.6);
    // A long bridge tapers toward the glabella. The tip, wings, columella
    // and nasolabial crease share a width and move with the apex height.
    const n = x / this.nose,
      h = y - this.tip,
      width = 9.5 + 2 * ramp(h / 32);
    const bridge = (8 + 10 * p.noseBridge) * bell(n, width) * bell(h - 12, 36) * ramp((h + 9) / 11);
    const apex = (7 + 8 * p.noseTip) * bell(n, 10) * bell(h, 9.3);
    const wing =
      11.1 * bell(n - 11.6, 5.1) * bell(h + 2.6, 7.2) +
      4.9 * bell(n, 3.5) * bell(h + 7, 4.6) -
      1.95 * bell(n - 17.8, 3) * bell(h + 3, 6);
    const fold =
      -(0.24 + 1.9 * p.maturity) *
      bell(x - 16 * this.nose + Math.min(h, 0) * 0.47, 4.2) *
      bell(h + 16, 17);
    // Philtral columns, muzzle and labiomental crease make the transition
    // between the lip border and the chin concave in profile.
    const muzzle =
      3.8 * bell(x, 25) * bell(y - this.mouth, 16) +
      (0.81 * bell(x - 5, 3.2) - 0.62 * bell(x, 3.5)) * bell(y - this.mouth - 12, 8) -
      1.65 * bell(x, 18) * bell(y - this.mouth + 14, 5.1);
    return (socket + cheek + bridge + apex + wing + fold + muzzle) * ramp((70 - x) / 10);
  }

  /**
   * @param u - Lateral position on a width-normalized frontal chart.
   * @param y - Height above the chin. @returns Skin position in the local
   * frame. Using a squarer front than a pure ellipse keeps both cheeks
   * facing the camera. The correction fades out on the cranial dome.
   */
  skin(u: number, y: number): V {
    const [, r, front, , side] = this.ring(y);
    const q = Math.min(1, Math.abs(u) / 70);
    const plane = 0.3 * ramp((215 - y) / 58) * ramp(y / 35);
    const z = side + (front - side) * Math.sqrt(1 - q * q) * (1 + plane * q * q);
    return [(u * r) / 70, y, z + this.relief(u, y)];
  }

  /**
   * @param a - Signed azimuth in radians measured from the face toward +X.
   * @param y - Canonical height. @returns Full circumferential shell point.
   * The back is an ellipse meeting the front at vertical tangents.
   */
  shell(a: number, y: number): V {
    const [, r, , back, side] = this.ring(y);
    return Math.cos(a) >= 0
      ? this.skin(70 * Math.sin(a), y)
      : [r * Math.sin(a), y, side + (side - back) * Math.cos(a)];
  }
}
