import { rotateVector, type MotionSide as Side, type MotionVec as V } from "@scenurgy/asset-sdk";
import { add, clamp, ease, euler, mix } from "./geometry";
import type { Gait, GaitControls, Waypoint } from "./input";

/** Intentional medium walk. Position values are metres, cadence is steps/s,
 * speed is signed m/s, swing and heading are radians, slope is rise/run.
 * Stance occupies 51% of a full stride, overlapping the opposite stance. */
const defaults: Required<GaitControls> = {
  speed: 1.2,
  cadence: 1.9,
  width: 0.16,
  lift: 0.155,
  stance: 0.51,
  heading: 0,
  swing: 0.135,
  limp: 0,
  load: 0,
  slope: 0,
  stepHeight: 0,
  stepDepth: 0.35,
};

/** @param leg - Hip-to-ankle height in bind metres.
 * @param run - Jog rather than walking.
 * @param pace - Optional target travel in m/s when retiming a live cycle.
 * @returns A level, repeatable gait
 * in the same authored units as an arbitrary Director track. The stride
 * length scales with the leg, not with a hat, torso or long-necked head.
 * See README for the capture and why stance is the flat plant only. */
export function levelStride(leg: number, run: boolean, pace?: number) {
  const normal = leg * (run ? 1.365 : 0.77);
  const reference = (2 * normal) / (run ? 0.75 : 1.125);
  const speed = pace ?? reference;
  if (!(speed > 0 && Number.isFinite(speed))) throw RangeError("Expected a positive gait speed");
  // A brisk walk or sprint is not just a sped-up jog. Allocate part of the
  // speed increase to longer strides, bounded by the planted leg's reach.
  const step = normal * (1 + clamp((speed / reference - 1) * 0.25, -0.14, 0.15));
  const cadence = speed / step;
  const duration = 2 / cadence;
  return {
    step,
    duration,
    controls: {
      speed,
      cadence,
      swing: run ? 0.33 : defaults.swing,
      lift: leg * (run ? 0.3 : 0.18),
      stance: run ? 0.16 : defaults.stance,
      width: leg * (run ? 0.09 : 0.14),
    },
  };
}

/** @param stance - Fraction of a stride with the ankle pinned.
 * @returns Continuous walking-to-running style, even during a limp. */
const running = (stance: number) => clamp((0.5 - stance) / 0.18);

/** Route integrals at a common quadrature knot. */
interface Knot {
  /** Horizontal travel and continuous elevation, excluding discrete risers. */
  at: V;
  /** Signed distance in metres used to count treads. */
  distance: number;
  /** Integral of cadence measured in steps. */
  phase: number;
}

/** @param duration - Active window in seconds including all repeated passes.
 * @param controls - Pure sample at seconds since the window began.
 * @param strength - Envelope applied to velocity before integration. A
 * fading step shortens its remaining travel without undoing prior distance.
 * @returns Seekable integrated route. Stance samples invert accumulated cadence
 * at integer step numbers, so the same foot references the exact same point
 * even as speed, heading, width and cadence change. No dependence on render FPS.
 */
export function compileGait(
  duration: number,
  controls: (time: number) => GaitControls,
  strength: (time: number) => number = () => 1,
) {
  const atTime = (time: number) => {
    const c = { ...defaults, ...controls(time) };
    const gain = strength(time);
    c.speed *= gain;
    c.swing *= gain;
    c.lift *= gain;
    return c;
  };
  // 60 quadrature intervals per second resolve steering and acceleration
  // independently of display sampling. Cap long takes at 4096 intervals.
  if (!(duration > 0)) throw RangeError("Gait requires a positive window");
  const count = clamp(Math.ceil(duration * 60), 1, 4096);
  const dt = duration / count;
  const knots: Knot[] = [];
  let prev: Knot = { at: [0, 0, 0], distance: 0, phase: 0 };
  knots.push(prev);
  for (let i = 1; i <= count; i++) {
    // Midpoint integration is exact for constant yaw and a linear speed ramp.
    const c = atTime((i - 0.5) * dt);
    if (!(c.cadence > 0 && c.stepDepth > 0)) throw RangeError("Invalid step interval");
    const ds = c.speed * dt;
    prev = {
      at: add(prev.at, [ds * Math.sin(c.heading), ds * c.slope, ds * Math.cos(c.heading)]),
      phase: prev.phase + c.cadence * dt,
      distance: prev.distance + ds,
    };
    knots.push(prev);
  }

  /** @param i - Continuous table coordinate. @param plant - Snap feet to
   * tread surfaces while the pelvis follows their mean grade.
   * @returns Position, orientation and cadence at that exact route coordinate. */
  function lookup(i: number, plant: boolean) {
    const j = Math.min(count - 1, Math.floor(i)),
      f = i - j;
    const a = knots[j],
      b = knots[j + 1];
    if (!a || !b) throw RangeError("Invalid gait coordinate");
    const c = atTime(i * dt);
    const treads = (a.distance + (b.distance - a.distance) * f) / c.stepDepth;
    const elevation = c.stepHeight * (plant ? Math.round(treads) : treads);
    return {
      controls: c,
      phase: a.phase + (b.phase - a.phase) * f,
      root: {
        position: add(mix(a.at, b.at, f), [0, elevation, 0]),
        heading: c.heading,
        width: c.width,
        slope: c.slope,
      },
    };
  }

  /** @param step - Integer at midstance. @returns Route sample found by binary
   * search on monotone cadence. Truncate strides beyond the authored interval. */
  function anchor(step: number): Waypoint {
    let l = 0,
      r = count;
    while (r > l + 1) {
      const m = (l + r) >>> 1;
      if ((knots[m]?.phase ?? 0) < step) l = m;
      else r = m;
    }
    const a = knots[l],
      b = knots[r];
    if (!a || !b) throw RangeError("Missing cadence sample");
    return lookup(l + clamp((step - a.phase) / (b.phase - a.phase)), true).root;
  }
  return (time: number): Gait => ({ ...lookup(clamp(time / duration) * count, false), anchor });
}

/** @param gait - Route and style at the requested instant.
 * @param side - Anatomical side. @param ankle - Rest height in metres above the sole.
 * @returns A foot pivot in route space, its Euler orientation, contact flag and
 * swing fraction. A planted pivot and orientation are constant throughout stance.
 */
export function footfall(gait: Gait, side: Side, ankle: number) {
  const { controls: c, phase } = gait;
  const sign = side === "left" ? 1 : -1;
  const parity = side === "left" ? 0 : 1;
  // A positive limp shortens the left stance and lowers left clearance.
  // Keep at least 5% of the stride for each phase so no join can divide by zero.
  const stance = clamp(c.stance - 0.11 * sign * c.limp, 0.05, 0.95);
  const from = 2 * Math.floor((phase - parity) / 2) + parity;
  const swing = clamp((phase - from - stance) / (2 - 2 * stance));
  /** @param p - Midstance sample. @returns Ankle center above the tread. */
  const pivot = (p: Waypoint) =>
    add(
      p.position,
      rotateVector([(sign * p.width) / 2, ankle, 0], euler([-Math.atan(p.slope), p.heading, 0])),
    );
  // Sample the exact anchor on both halves of stance. A numerically tiny
  // sine at π must never change even the last bit of a locked orientation.
  if (swing === 0 || swing === 1) {
    const p = gait.anchor(from + 2 * swing);
    const turn: V = [-Math.atan(p.slope), p.heading, 0];
    return { position: pivot(p), turn, contact: true, swing };
  }
  const a = gait.anchor(from),
    b = gait.anchor(from + 2);
  const start = pivot(a),
    end = pivot(b);
  const run = running(c.stance);
  // Ankle travel lags hip travel: the knee comes through before the
  // heel. Fit a monotone quintic, with zero velocity at both contacts,
  // to the normalised heel-to-heel displacement (about 1/3 at mid-swing).
  // Keep authored stair clearance and reversed movement independent.
  // Fade the asymmetry through a stop instead of jumping when reversing.
  const forward = c.stepHeight === 0 ? ease(c.speed / 0.35) : 0;
  const arch = swing * (1 - swing);
  const recovery =
    swing * swing * (3 - 2 * swing) -
    (3 - 0.45 * run + (5.4 - 3 * run) * (swing - 0.5)) * arch * arch;
  const t = forward === 1 ? recovery : forward * recovery + (1 - forward) * ease(swing);
  const path = mix(start, end, t);
  const rise = end[1] - start[1];
  const ramp = c.stepHeight === 0 ? t : ease(rise > 0 ? 2 * swing : 2 * swing - 1);
  // Broader recovery than a squared sine, especially just after toe-off.
  // A short quintic shoulder makes takeoff and landing C1. Ankle height
  // bounds plantar flexion on short or fading steps.
  const u = swing + (0.38 - 0.23 * run) * arch;
  const plateau = 4 * u * (1 - u);
  const arc = plateau * (1 - (0.52 - 0.61 * run) * (1 - plateau)) * ease(arch * 9);
  const wave = forward === 1 ? arc : forward * arc + (1 - forward) * Math.sin(Math.PI * swing) ** 2;
  const lift = wave * c.lift * (1 - 0.32 * sign * c.limp);
  // Account for the toe lever while the ankle is rising. A cubic bound
  // approximates the available rotation before the toe reaches the floor;
  // avoid a high pitch just after push-off on short or lightly lifted feet.
  const clearance = lift / Math.max(0.001, 2.6 * ankle);
  const roll = wave * (1.12 + 0.31 * run - (1.85 - 0.25 * run) * ease((swing - 0.37) / 0.62));
  const limited = Math.min(roll, clearance * (1 + clearance * (0.16 + 0.27 * clearance)));
  const pitch =
    forward === 1
      ? limited
      : forward * limited +
        (1 - forward) * 0.28 * Math.sin(2 * Math.PI * swing) * wave * clamp(c.speed / 0.35, -1, 1);
  const turn: V = [
    pitch - Math.atan(a.slope + (b.slope - a.slope) * t),
    a.heading + (b.heading - a.heading) * t,
    0,
  ];
  return {
    position: [path[0], start[1] + rise * ramp + lift, path[2]] as V,
    turn,
    contact: false,
    swing,
  };
}

/** @param gait - Integrated route. @param leg - Hip to ankle length, metres.
 * @returns Pelvic displacement in actor metres and additive Euler deltas.
 * Side-to-side transfer follows midstance. Angular momentum is countered by
 * the chest and contralateral arms. These are stylistic coefficients, tuned
 * relative to leg length, without introducing additional contact constraints. */
export function stride(gait: Gait, leg: number) {
  const { controls: c, phase } = gait;
  const s = Math.sin(Math.PI * phase),
    lateral = Math.cos(Math.PI * phase);
  // Short contact gives spring-like compression, while walking vaults over
  // the supporting leg and drops at double support. Blend continuously.
  const run = running(c.stance);
  // Compression follows, rather than anticipates, the supporting foot.
  // Reuse the two carriers for the small phase delays (one cycle/stride).
  const spring = 0.81 * s - 0.586 * lateral;
  const crouch =
    (1 - run) * (0.013 + 0.028 * s * s) +
    run * (0.099 - 0.108 * spring * spring) +
    0.025 * c.load +
    0.026 * c.limp * lateral;
  const transfer = (0.027 - 0.033 * run) * lateral + (0.016 - 0.005 * run) * s;
  const offset: V = [leg * transfer, -leg * crouch, 0];
  const rotations: Record<string, V> = {
    hips: [0, 0.052 * s, 0.026 * lateral],
    spine: [0.015 + 0.122 * run + 0.08 * c.load + 0.19 * c.slope, -0.089 * s, -0.043 * lateral],
    chest: [0.026 * c.load, -0.037 * s, -0.014 * lateral],
    neck: [-0.021 - 0.065 * run, 0.076 * s, 0.03 * lateral],
  };
  for (const side of ["left", "right"] as const) {
    const sign = side === "left" ? 1 : -1;
    // The elbow trails the arm by ~7% of one stride. A loaded or limping
    // actor reduces swing amplitude without freezing the shoulder girdle.
    const swing = sign * s * c.swing * (1 - 0.46 * c.load - 0.25 * sign * c.limp);
    rotations[side + "Shoulder"] = [0, -0.035 * s, sign * (0.025 + 0.025 * run)];
    rotations[side + "UpperArm"] = [0.032 + 0.395 * run - swing, 0, 0.035 * sign];
    rotations[side + "Forearm"] = [
      -0.105 - 1.48 * run - 0.13 * sign * (0.91 * s - 0.42 * lateral),
      0,
      0,
    ];
    rotations[side + "Hand"] = [0.04 * sign * lateral, 0, -0.062 * sign];
  }
  return { offset, rotations };
}
