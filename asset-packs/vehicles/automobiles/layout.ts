import type { Vec3 } from "@scenurgy/contracts";
import type { CarParameters } from "./parameters";

/** Continuous profile anchors. Fractions of stock length are measured from
 * midships. The first two columns are the front and rear glass feet, followed
 * by the longitudinal runs of the front and rear screens and the share of the
 * body below the windows. These proportions describe body architecture only.
 * For example, the pickup leaves a long bed, the van moves the windscreen
 * over the front axle, and the coupe trades rear headroom for a long backlight.
 * No entry chooses a wheel, nose drawing, equipment or preset. */
const profiles = {
  sedan: [0.222, -0.301, 0.164, 0.137, 0.603],
  hatchback: [0.253, -0.434, 0.171, 0.069, 0.585],
  wagon: [0.221, -0.437, 0.151, 0.06, 0.584],
  coupe: [0.156, -0.316, 0.154, 0.156, 0.644],
  suv: [0.241, -0.431, 0.147, 0.068, 0.578],
  offroad: [0.217, -0.446, 0.079, 0.027, 0.559],
  pickup: [0.228, -0.164, 0.105, 0.028, 0.587],
  supercar: [0.262, -0.252, 0.199, 0.141, 0.659],
  van: [0.37, -0.461, 0.126, 0.02, 0.544],
} as const;

/** @param d - Shared metre-based layout. Models needs a real entry floor and
 * footwell. The signed legacy display tub still uses the belt-height shelf. */
export function previewCabinDatums(d: {
  readonly floor: number;
  readonly belt: number;
  readonly cabinTop?: number;
}) {
  const floor = d.floor + 0.071;
  const trim = d.belt - 0.17;
  // Reserve space above the 120 mm cushion for a seated silhouette before
  // sizing the mounting rails. Short sports cockpits need low buckets rather
  // than a van's pedestal, but cannot lower the hardware through the floor.
  const railTop = Math.max(floor + 0.113, (d.cabinTop ?? Infinity) - 1.045);
  const seat = Math.min(railTop, trim, floor + Math.max(0.18, (d.belt - floor) * 0.46));
  return { floor, trim, seat };
}

/** @param v - Proposed measurement. @param lo - Closed lower limit.
 * @param hi - Closed upper limit. @returns Feasible value for a relative styling control. */
export const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(v, hi));
/** @param a - Initial value. @param b - Final value. @param t - Fraction along the segment.
 * @returns Affine interpolation, including both endpoints. */
export const mix = (a: number, b: number, t: number) => a + t * (b - a);
/** @param t - Normalised longitudinal progress. @returns Cubic easing with level tangents at the joins. */
export function ease(t: number) {
  const x = clamp(t, 0, 1);
  return x * x * (3 - 2 * x);
}

/** Steering and suspension travel are specified relative to the wheel
 * centre. Keep the same arm limit in both the swept volume and the rig. */
export const maxArmSwing = 0.25;
const streetLock = (34 * Math.PI) / 180;

/** @param d - Unsteered wheel and body datums, metres.
 * @returns Width and crown of the articulated opening, and its safe lock.
 * This fits the live liner to the tyre, never the tyre size to its animation.
 * The signed static provider does not install moving steering stock. */
function movingWell(d: {
  r: number;
  rim: number;
  track: number;
  half: number;
  tyre: number;
  floor: number;
  gap: number;
}) {
  const { r, rim, track, half, tyre, floor, gap } = d;
  const b = tyre / 2;
  // With the kingpin through the wheel centre, steer and roll preserve
  // each vertex's radius around that centre. Include all outer meridian
  // stations in wheels.ts (crown, shoulder, sidewall, bead). Their largest
  // 3D radius bounds the YZ projection through the entire steering sweep.
  const wall = r - rim;
  const envelope = Math.max(
    Math.hypot(0.54 * b, r),
    Math.hypot(0.86 * b, r - 0.1 * wall),
    Math.hypot(0.972 * b, r - 0.26 * wall),
    Math.hypot(b, r - 0.5 * wall),
  );
  // A Far arch uses ten chords per semicircle. Its inradius must contain
  // the swept rubber at full jounce plus 2 mm for merged section knots.
  const opening = (envelope + 0.35 * gap + 0.002) / Math.cos(Math.PI / 20);
  // In X a cylinder sweeps b*cos(a)+r*sin(a). The wishbone can also pull
  // it inboard: for available depth t from hub to liner, arm reach ≤ t,
  // so at least t*cos(swing)-rise*sin(swing) remains. Keep a 320 mm
  // central floor even on an unusually narrow car with very inset wheels.
  const c = Math.cos(maxArmSwing);
  const margin = Math.max(0, r - floor - 0.065) * Math.sin(maxArmSwing) + 0.003;
  const room = (track - 0.16) * c - margin;
  const lock = Math.min(
    streetLock,
    Math.asin(Math.min(1, room / Math.hypot(b, r))) - Math.atan2(b, r),
  );
  const depth = (b * Math.cos(lock) + r * Math.sin(lock) + margin) / c;
  return { gap: Math.max(gap, opening - r), inner: Math.min(half - 0.49, track - depth), lock };
}

/** The side and end sheet turn together at the edge of the wheel envelope.
 * Rise and return depth are distances from the stock pan in metres. A
 * lamp/plate rebate is optional; narrow pressed lips need no such recess. */
export interface Valance {
  readonly rise: number;
  readonly tuck: number;
  readonly recess?: number;
}

/** Measured hard points for a particular coachbuilder (metres, +Z forwards).
 * Unlike a styling percentage, the glass feet and axle positions on an
 * existing platform must not move when paint or hardware options change. */
export interface CoachSurvey {
  /** Surveyed axle tracks in metres (front and rear). */
  readonly tracks?: readonly [number, number];
  /** Vertical rise of the glass foot from scuttle to rear screen, in metres. */
  readonly waistRise?: number;
  readonly front: number;
  readonly rear: number;
  readonly frontBase: number;
  readonly rearBase: number;
  readonly roofFront: number;
  readonly roofRear: number;
  readonly pillar: number;
  readonly belt: number;
  readonly radius: number;
  readonly frontDrop: number;
  readonly rearDrop: number;
  /** Forward sweep of the upper edge of the rear apron, in metres. */
  readonly rearRake?: number;
  /** Omitting a pressing retains the flat floor at that end. */
  readonly rearPress?: Valance;
  readonly frontPress?: Valance;
  readonly glassWidth: number;
  readonly quarter: boolean;
  /** Start of an optional fixed quarter light along the greenhouse, 0..0.23. */
  readonly quarterStart?: number;
  /** Measured rear door cut in greenhouse coordinates. Share with the pillar,
   * card and mechanism, rather than moving only the painted seam. */
  readonly rearPost?: number;
  /** Scuttle-end jamb in the same coordinate system. */
  readonly frontPost?: number;
  /** Raise the exponent for a flat deck with a short rounded nose. */
  readonly frontRoll?: number;
  /** Carry the exterior enamel through fixed window posts. */
  readonly paintedPillars?: boolean;
  /** A coachbuilder supplying its own full-height rear sheet (including
   * tailPanel and boot) also supplies the lower latch station and swing.
   * Absent on shelf lids, conventional short hatches and stock recipes. */
  readonly liftgate?: {
    /** Position above the apron foot in normalised bumper coordinates. */
    readonly sill: number;
    /** Opening arc around the transverse hatch or deck pivot in radians. */
    readonly radians: number;
  };
  /** Measured left side facing +Z. The original provider signs left as
   * -X; a native RH camera looking along +Z has left at +X. */
  readonly leftX?: -1 | 1;
  readonly frontHinged?: boolean;
  readonly lugCount?: number;
  readonly stampedVent?: number;
  /** Round punched vents on a continuous dished steel rim, rather than angular blades. */
  readonly pressedDish?: boolean;
  readonly contrastBonnet?: boolean;
  readonly plateFractions?: readonly [front: number, rear: number];
}

/** @param p - Complete, validated assignment.
 * @param survey - Optional factory drawing; no effect on signed legacy assemblies.
 * @param articulated - Only live Models and Games have steerable stock.
 * @returns Shared design datums in right-handed metres. A new level may
 * resample the surfaces but never moves an axle, window sill or panel joint.
 */
export function layout(p: CarParameters, articulated = false, survey?: CoachSurvey) {
  const [cowl, back, rake, slope, ratio] = profiles[p.body];
  const q = p.boxiness / 100,
    age = p.era / 100,
    attack = p.aggression / 100;
  const length = p.length,
    nose = length / 2,
    tail = -nose,
    half = p.width / 2,
    floor = p.clearance / 1000;
  // Keep 320 mm for the shallowest greenhouse. The short-body limit keeps a
  // usable rocker and a high enough scuttle even on a raised, low-roof coupe.
  const belt =
    survey?.belt ??
    clamp(
      floor + (p.height - floor) * (ratio + 0.0014 * (p.beltLine - 50)),
      Math.max(floor + 0.49, 0.738 + floor * 0.19),
      p.height - 0.32,
    );
  // The free cabin length is allocated before either glass rake. On a short
  // pickup the forward screen foot advances to make up the lost rear seat width.
  const rearBase = survey?.rearBase ?? back * length;
  const frontBase =
    survey?.frontBase ??
    Math.max(rearBase + 1.5, (cowl + 0.03 * (age - 0.5) - 0.0011 * (p.hoodLength - 50)) * length);
  const cabin = frontBase - rearBase;
  const frontRun = rake * (0.65 + 0.007 * p.windscreen) * length;
  const backRun = slope * (0.53 + 0.0094 * p.rearSlope) * length;
  // Preserve at least 720 mm of continuous roof. Scaling the two requests
  // together keeps their relative rake on an unusually short glasshouse.
  const k = Math.min(1, (cabin - 0.72) / (frontRun + backRun));
  const roofFront = survey?.roofFront ?? frontBase - frontRun * k,
    roofRear = survey?.roofRear ?? rearBase + backRun * k;
  const pillar = survey?.pillar ?? rearBase + cabin * (p.doors === "two" ? 0.37 : 0.515);
  const glassWidth = survey?.glassWidth ?? half * (0.831 + 0.048 * q - 0.024 * attack);
  const base = (length * p.wheelbase) / 100;
  const shift = (p.bias - 50) * 0.00023 * length;
  const front = survey?.front ?? shift + base / 2,
    rear = survey?.rear ?? shift - base / 2;
  // The shoulders blend into a rolled nose. Keep enough metal above a tyre
  // at the axle by reserving a full lip, an air gap and a narrow paint band.
  // Reserve 270 mm minimum tyre radius and 60 mm of fascia return
  // even on a short wheelbase variant with the maximum forward shift.
  const gap = 0.025 + floor * 0.19;
  const rounding = Math.min(
    0.049 + 0.102 * (1 - q),
    nose - Math.max(front, -rear) - gap - 0.33,
    nose + rearBase - 0.045,
    nose - frontBase - 0.045,
  );
  const dropFront = survey?.frontDrop ?? 0.075 + 0.116 * attack + 0.031 * (1 - q);
  const dropRear = survey?.rearDrop ?? 0.025 + 0.046 * (1 - q);
  /** @param z - Nominal body section. @returns Height at the outer shoulder.
   * Start the roll late so the bonnet slopes gently over the wheel arch. */
  function waist(z: number): number {
    return belt + (survey?.waistRise ?? 0) * clamp((frontBase - z) / (frontBase - rearBase), 0, 1);
  }
  function shoulder(z: number): number {
    const u =
      z >= frontBase ? (z - frontBase) / (nose - frontBase) : (rearBase - z) / (rearBase - tail);
    return (
      waist(z) -
      0.032 -
      (z >= frontBase ? dropFront : dropRear) *
        Math.max(0, u) ** (z >= frontBase ? (survey?.frontRoll ?? 2.4) : 2.4)
    );
  }
  const wheelLimit = Math.min(
    0.47,
    (Math.min(shoulder(front), shoulder(rear)) - 0.042 - gap) / 2,
    nose - Math.max(front, -rear) - rounding - gap - 0.06,
  );
  const r = survey?.radius ?? mix(0.27, wheelLimit, p.wheelSize / 100),
    tyre = p.tyreWidth / 1000;
  const rim = (r * p.rimSize) / 100;
  // The tread stays tucked beneath the widest fender. Tyre width therefore
  // changes the centre track, not the vehicle's declared body width.
  // A common well must clear the more inboard of the two axles.
  const track = survey?.tracks
    ? Math.min(...survey.tracks) / 2
    : half - tyre / 2 - 0.018 - 0.092 * (1 - p.track / 100);
  /** @param z - Nominal section. @param v - Fraction of height between floor and shoulder.
   * @returns Half-width, from the rocker tuck to the shoulder highlight. The
   * fourth power concentrates the taper near the two bumpers. A local cosine
   * swelling above each wheel leaves the belt treatment independent of stance. */
  function flank(z: number, v: number): number {
    const bow = z > 0 ? 1 : 0.88;
    const delta = Math.min(Math.abs(z - front), Math.abs(z - rear));
    const bulge = 1 - ease((delta - r * 0.45) / (r * 1.7));
    const waist = (0.016 + (0.03 * p.haunch) / 100) * (1 - bulge);
    const pinch = (0.032 + 0.056 * (1 - q)) * Math.abs(z / nose) ** 6 * bow;
    const foot = 0.067 * (1 - 0.56 * q) * (1 - v) ** 4;
    const crown = 0.039 * v ** 9;
    // A wide van may carry its upper corner all the way to the last pillar.
    // Limit the loss of width at the belt so its window never overhangs the ledge.
    return (
      Math.max(half - waist - pinch, glassWidth + 0.066) -
      foot -
      crown -
      0.012 * Math.sin(v * Math.PI * 2)
    );
  }
  /** @param side - Sign of the longitudinal end. @param u - X in signed fractions of half-width.
   * @param v - Normalised height. @param offset - Outward relief in metres.
   * @returns A point on the actual bumper. At u=±1 this is the terminating side
   * section. Both ends share the cap equations with their optical trim. */
  function end(side: number, u: number, v: number, offset = 0): Vec3 {
    const z = side * nose;
    const press = side < 0 ? survey?.rearPress : survey?.frontPress;
    // A saloon apron rolls under the bumper, not all the way down to
    // sill height. Spread the rise over more stock than the tuck, so
    // the drawn hem becomes nearly horizontal without reversing Y.
    const rise = press ? press.rise * Math.max(0, 1 - v / 0.43) ** 2 : 0;
    const tuck = press ? press.tuck * Math.max(0, 1 - v / 0.32) ** 2 : 0;
    // Close the recess before reaching either quarter panel. Its lower
    // tangent lies on the same row used by the bumper breakaway skirt.
    const recess =
      press && press.recess
        ? press.recess *
          ease((v - 0.5) / 0.056) *
          ease((0.926 - v) / 0.064) *
          ease((1 - Math.abs(u)) / 0.12)
        : 0;
    const sweep = side < 0 ? (survey?.rearRake ?? 0) : 0;
    // A raked estate tail has a square shoulder below its D-pillar. Do
    // not round its upper return past the window foot, which folds the side.
    const round = rounding * (0.38 * u * u + 0.62 * u ** 6) * (sweep ? 1 - 0.72 * v * v : 1);
    const chin = (0.035 + 0.02 * attack) * (1 - v) ** 3 + 0.013 * v ** 6;
    return [
      flank(z, v) * u,
      mix(floor, shoulder(z), v) + (0.047 - 0.021 * q) * (1 - u ** 4) * v ** 3 + rise,
      side * (nose - round - chin + offset - tuck - recess) + sweep * v,
    ];
  }
  const well = articulated
    ? movingWell({ r, rim, track, half, tyre, floor, gap })
    : { gap, inner: half - 0.49, lock: 0 };
  return {
    ...(survey && { survey }),
    cabinTop: p.height,
    half,
    nose,
    tail,
    front,
    rear,
    belt,
    floor,
    frontBase,
    rearBase,
    roofFront,
    roofRear,
    pillar,
    glassWidth,
    track,
    r,
    tyre,
    rim,
    gap: well.gap,
    inner: well.inner,
    maxSteer: well.lock,
    // A larger liner must not feed back into a larger spring stroke.
    travel: gap * 0.35,
    mountX: articulated ? well.inner - 0.02 : half - 0.51,
    waist,
    shoulder,
    flank,
    end,
  };
}
/** Coherent frame shared by the provider, render passes and contact proxies. */
export type Layout = ReturnType<typeof layout>;

/** @param d - Dimensions used by both tyre construction and motion.
 * @param side - Signed outboard X. @param z - Front or rear axle, in metres.
 * @returns Hub, outboard ball joint and the two inboard pivots' common line.
 * The spindle extends to −1.12 half widths; the bearing is at −1.03, just
 * outside the casing. The pivots stay 20 mm inside the liner. */
export function wishbone(d: Layout, side: number, z: number) {
  const track = d.survey?.tracks ? d.survey.tracks[z === d.front ? 0 : 1] / 2 : d.track;
  const hub: Vec3 = [side * track, d.r, z];
  const joint: Vec3 = [side * (track - (1.03 * d.tyre) / 2), d.r, z];
  const mount: Vec3 = [side * d.mountX, d.floor + 0.065, z];
  return { hub, joint, mount };
}
