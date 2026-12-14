import { measured } from "../base/registration";
import { proportions, usesStudio } from "../base/edition";
import { defaults, headHeight, type Human } from "../parameters";
import type { V } from "../mesh";
import { traitsOf, type Traits } from "../../species/traits";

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
  [14, 39, 85, 12, 48],
  [24, 48, 85, -5, 35],
  [35, 55, 87, -24, 22],
  [48, 60, 88, -42, 9],
  [62, 64, 88, -62, -1],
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
  /** Optional continuous responses, already resolved by the species provider. */
  readonly traits: Traits | undefined;
  /** Vertical and lateral expansion of the orbital aperture, unit fraction. */
  readonly orbit: number;
  /** Replacement of the human nasal bridge by a broad nasal plane, 0–1. */
  readonly snout: number;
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
  private readonly reference?: Face;
  /** Current registered frame; distinguish it from motion-ready 1.3. */
  get studio() {
    return this.reference !== undefined;
  }

  /** Never project the scan through a cranial pole or into the throat
   * from below the chin. The lower jaw and forehead between them use
   * the complete registered silhouette. */
  private contact(y: number) {
    return ramp(y / 11) * ramp((230 - y) / 12);
  }

  /**
   * @param p - Validated adult dimensions. Limits keep the eyes inside their
   * respective orbital patches and the mouth below the nose even at extremes.
   * @param retainedOptics - Decode the original pre-motion visual stream for exact saves.
   */
  constructor(
    readonly p: Human,
    readonly retainedOptics = false,
  ) {
    // Dressing depends on Face, even outside the rendering pass. Resolve
    // once here rather than moving only the skin after eye/hair fitting.
    // The old neutral is subtracted as a differential, so existing handles
    // still edit the whole portrait without doubling the source anatomy.
    if (!retainedOptics && usesStudio(p))
      this.reference = new Face(
        proportions({ ...defaults, asymmetry: 0, femininity: p.femininity }, false),
      );
    const t = (this.traits = traitsOf(p));
    this.orbit = t?.largeEyes ?? 0;
    // A forward jaw can retain a mostly human nose. Either a cat's
    // rhinarium or a lizard's rostrum replaces it more completely. Taking
    // a bounded sum keeps a mixed snout from growing two bridges.
    this.snout = t ? Math.min(1, t.feline + t.reptile + 0.4 * t.muzzle) : 0;
    this.k = headHeight(p) / 230;
    this.depth = 0.9 + 0.2 * p.faceDepth;
    // Retain at least 1 mm of bridge and temple room at the widest eye.
    // A smaller female jaw does not require a smaller interocular interval.
    // At full expansion centre the aperture in the 12..52 chart patch.
    // The 18 mm half-width leaves 1.1 mm for the lid return. The maximum
    // 12 mm vertical opening still leaves 6.4 mm for the lower rim.
    this.eye = mix(28.3 + 5.2 * p.eyeSpacing, 31.5 + p.eyeSpacing, this.orbit);
    this.eyeRadius = mix(
      // The Studio orbital spans are broader than the old chart.
      // Its separate eyeballs are about 25 mm across. Keep approximately
      // 26 mm visible between the two lid corners, rather than inflating
      // the aperture along with the mean increase in temple breadth.
      (12.2 + 3.5 * p.eyeSize + 0.75 * p.femininity) * (this.studio ? 0.87 : 1),
      16 + 2 * p.eyeSize,
      this.orbit,
    );
    this.opening = mix(
      // The registered corneal rim is broader. An 8 mm resting opening
      // covers the top of the iris without attenuating the widen control.
      3.06 +
        3.12 * p.eyeOpening +
        0.58 * p.femininity -
        (this.studio ? (0.49 + 0.22 * p.femininity) * (1 - (p.eyeOpening * 2 - 1) ** 2) : 0),
      9 + 3 * p.eyeOpening,
      this.orbit,
    );
    // Move the seam toward the nose. Leave enough philtrum for the
    // shortest nose-to-mouth setting and space for a deep lip roll.
    this.mouth = 42 + 6 * p.mouthHeight;
    this.lips = 24.5 + 6.5 * p.mouthWidth;
    this.tip = 81 - 10 * p.noseLength;
    this.nose = 0.86 + 0.34 * p.noseWidth - 0.07 * p.femininity;
    this.brow = 120 + 9 * p.browHeight + 2.8 * p.femininity + 7 * this.orbit;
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
    if (this.traits?.cranium) {
      // A shared smooth dilation lifts the dome by at most 40 mm, sweeps
      // it back 18 mm and broadens it one fifth. Apply after sampling,
      // including to hair, hats and appendages. The 130 mm orbital rim,
      // below which the mobile lid arcs sit, is a stationary boundary.
      const dome = this.traits.cranium * ramp((y - 130) / 90);
      return [
        this.k * x * (1 + 0.2 * dome),
        this.p.height + this.k * (y + chin + 40 * dome - 230),
        this.k * this.depth * (z - 18 * dome),
      ];
    }
    return [this.k * x, this.p.height + this.k * (y + chin - 230), this.k * this.depth * z];
  }

  /** @param u - Signed frontal abscissa.
   * @param y - Height above the chin in sculpt millimetres.
   * @returns Extra forward reach of both jaws. The fourth-power bell
   * leaves the incisors on a broad shelf before turning back under the
   * cheeks at |u| ≈ 37. Fade out at both the chin cap and the glabella.
   * A separately translated chin pad in ring() rounds off the underside.
   */
  projection(u: number, y: number): number {
    const reach = this.traits?.muzzle;
    if (!reach) return 0;
    return 56 * reach * Math.exp(-((u / 37) ** 4)) * ramp(y / 38) * ramp((123 - y) / 60);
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
    // Spread jaw width over a 31 mm band on either side of the
    // mandibular angle. A narrow blend here produces a sharp change
    // of slope halfway down the cheek when the chin is also narrow.
    const jaw =
      (0.202 * (p.jawWidth - 0.5) + 0.142 * (0.5 - p.femininity) + 0.018 * p.muscle) *
      bell(y - 35, 31);
    const chin = (0.19 * (p.chinWidth - 0.5) + 0.12 * (0.5 - p.femininity)) * bell(y - 12, 14);
    const mass =
      0.174 * (p.fat - 0.32) * bell(y - 52, 43) + 0.099 * (p.cheeks - 0.35) * bell(y - 74, 31);
    // The lower eyelid sits on a wide malar pad. A gradual turn from
    // pad through mandibular angle prevents a slab-sided jaw in profile.
    const radius = w * (0.914 + 0.18 * p.faceWidth + jaw + chin + mass);
    const profile =
      front +
      (p.chinProjection - 0.5) * 12 * bell(y - 14, 13) +
      (0.5 - p.femininity) * 5 * bell(y - 148, 26);
    const t = this.traits;
    // Give a raised brow a matching mandibular angle, a feline face a
    // flared zygoma and a domed skull a tapered lower face. Across the
    // eye band the broader plane accommodates magnified ocular surfaces.
    const spread = t
      ? 0.15 * this.orbit * bell(y - 110, 35) +
        0.13 * (t.feline + 0.6 * t.reptile) * bell(y - 88, 26) +
        (0.13 * t.brow - 0.18 * t.cranium) * bell(y - 35, 42)
      : 0;
    // Shift the whole small end ring so the underside closes on its
    // actual centre. By the lip seam only the anterior projection remains.
    const pad = t ? 23 * t.muzzle * (1 - ramp(y / 42)) : 0;
    let s: Section = [y, radius * (1 + spread), profile + pad, back + pad, side + pad];
    if (this.reference) {
      const ref = this.reference.ring(y),
        row = y * 0.5,
        weight = this.contact(y),
        w = p.femininity;
      // The jaw pad still needs its own small return under the chin.
      // Match the full measured rear depth before the nape blends into
      // the vault, so neither the skin nor the hair tucks into a notch.
      const occiput = ramp((y - 8) / 26);
      // Release the tiny chin cap into the oval underside. Above 9 mm
      // the imported mandibular contour takes over without correction.
      const undercut = 8 * ramp(y / 2) * ramp((9 - y) / 7);
      s = [
        y,
        s[1] + weight * (measured("portrait", w, 0, row) - ref[1]),
        s[2],
        s[3] + weight * occiput * (measured("portrait", w, 1, row) - ref[3]),
        s[4] + weight * (measured("portrait", w, 2, row) - ref[4]) - undercut,
      ];
    }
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
      -7.8 * bell(orbital, 19) * bell(y - 111, 12) +
      (5.2 - 2.9 * p.femininity) * bell(orbital, 23) * bell(y - 126 + 0.15 * orbital, 9) -
      3.1 * bell(x - 59, 12) * bell(y - 125, 15);
    const cheek =
      (2.1 + 5.5 * p.cheekbones) * bell(x - 42, 17) * bell(y - 92, 15) +
      (9 * (p.cheeks - 0.3) + 5 * (p.fat - 0.35)) * bell(x - 45, 22) * bell(y - 63, 24) -
      (0.22 + 0.96 * p.maturity) * bell(orbital, 18) * bell(y - 99 - 0.13 * orbital, 4.6);
    // A long bridge tapers toward the glabella. The tip, wings, columella
    // and nasolabial crease share a width and move with the apex height.
    // Up to 1.1 mm of tip deviation, decaying toward the bony bridge.
    // The same chart is sampled by nostrils and skin, so they stay seated.
    const n = Math.abs(u - 1.1 * p.asymmetry * bell(y - this.tip, 21)) / this.nose,
      h = y - this.tip,
      width = 10.3 + 2.2 * ramp(h / 32);
    const bridge = (10 + 9 * p.noseBridge) * bell(n, width) * bell(h - 12, 36) * ramp((h + 9) / 11);
    const apex = (7.3 + 7 * p.noseTip) * bell(n, 10.8) * bell(h, 10.1);
    const wing =
      13.25 * bell(n - 12.35, 5.65) * bell(h + 2.25, 7.2) +
      4.9 * bell(n, 3.5) * bell(h + 7, 4.6) -
      2.44 * bell(n - 18.85, 3.1) * bell(h + 3, 6);
    const fold =
      -(0.24 + 1.9 * p.maturity) *
      bell(x - 16 * this.nose + Math.min(h, 0) * 0.47, 4.2) *
      bell(h + 16, 17);
    // Philtral columns, muzzle and labiomental crease make the transition
    // between the lip border and the chin concave in profile.
    const muzzle =
      4.6 * bell(x, 25) * bell(y - this.mouth, 16) +
      (0.81 * bell(x - 5, 3.2) - 0.62 * bell(x, 3.5)) * bell(y - this.mouth - 12, 8) -
      1.13 * bell(x, 18) * bell(y - this.mouth + 14, 5.1);
    // A few millimetres of side-to-side soft tissue imbalance, with
    // zero slope at the centre and temples. Maturity adds a shallow
    // hollow under the cheek and a pair of glabellar furrows.
    const uneven =
      p.asymmetry *
      Math.tanh(u / 23) *
      (1.65 * bell(orbital, 22) * bell(y - 79, 23) - bell(y - 42, 14));
    // Two subtle furrows above the glabella follow the arch rather
    // than tracing a horizontal line around the entire head. At full
    // maturity they recess by at most 0.63 mm in the reference sculpt.
    const forehead =
      bell(x, 37) *
      (0.63 * bell(y - 144 + 0.002 * x * x, 2.8) + 0.46 * bell(y - 153 + 0.003 * x * x, 3.1));
    const age =
      p.maturity ** 2 *
      (forehead +
        3.5 * bell(x - 51, 14) * bell(y - 63, 22) +
        1.4 * bell(x - 6.8, 2.6) * bell(y - 134, 14));
    let relief = socket + cheek + bridge + apex + wing + fold + muzzle + uneven - age;
    const t = this.traits;
    if (t) {
      // A paired supraorbital torus rises towards the temples. Its broad
      // root supports both eyebrow movement and the thinner outer ridge.
      const ridge = y - this.brow - 0.2 * orbital;
      relief +=
        t.brow * (11 * bell(orbital, 29) * bell(ridge, 9) + 4 * bell(x, 23) * bell(ridge - 4, 15));
      // Replace the alae gradually with a nasal plane and separated
      // whisker pads. Reptilian side rails continue up to the inner eye.
      // Relief in mm is bounded independently of the jaw's forward reach.
      const plane = (9 + 5 * p.noseTip) * bell(n, 16) * bell(h, 16);
      relief += this.projection(u, y) + this.snout * (plane - bridge - apex - wing - fold);
      relief +=
        t.feline *
        ((13 * bell(x - 13, 12) - 3 * bell(x, 3)) * bell(y - this.mouth - 12, 11) +
          14 * bell(n, 13) * bell(h + 1, 7));
      relief +=
        t.reptile *
        (9 * bell(x - 16, 10) * bell(h - 9, 23) +
          6 * bell(x - 45, 16) * bell(y - 88 + 0.22 * orbital, 7));
    }
    return relief * ramp((70 - x) / 10);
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
    let depth = z + this.relief(u, y);
    if (this.reference) {
      // Register the bridge shift with the source, not a second ghost
      // nose. The reference point travels in exactly the same chart.
      const eyeBand = bell(y - 110, 16) * bell(Math.abs(u) - this.eye, 19);
      const noseBand = bell(y - this.tip, 22) * bell(u, 20);
      const v = y + (76 - this.tip) * noseBand;
      const x =
        u +
        (this.reference.nose / this.nose - 1) * u * noseBand +
        Math.sign(u) * (this.reference.eye - this.eye) * eyeBand;
      const rest = this.reference.skin(x, v);
      // The native z above already contains the new side position; remove
      // its contribution before adding the absolute scan/reference delta.
      // This gives identical returned vertices at u = ±70, front or back.
      const edge = 1 - Math.sqrt(1 - q * q) * (1 + plane * q * q);
      const seam =
        edge *
        (side -
          this.reference.ring(y)[4] -
          (this.traits ? 23 * this.traits.muzzle * (1 - ramp(y / 42)) : 0));
      const source = measured("portrait", this.p.femininity, 3 + Math.abs(x) * 0.5, v * 0.5);
      // When the snout fully replaces the nose, dissolve the transplanted
      // bridge beneath the broad authored feline or reptilian nasal plane.
      depth +=
        this.contact(y) * (source - rest[2]) * (1 - this.snout * bell(u, 25) * bell(y - 80, 33)) -
        seam;
      if (q === 1) depth = side;
    }
    return [(u * r) / 70, y, depth];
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
