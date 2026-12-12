import { rotateVector, type MotionSide as Side, type MotionVec as V } from "@scenurgy/asset-sdk";
import { add, clamp, ease, euler, mix } from "./geometry";
import type { Gait, GaitControls, Waypoint } from "./input";

/** Intentional medium walk. Position values are metres, cadence is steps/s,
 * speed is signed m/s, swing and heading are radians, slope is rise/run.
 * Stance occupies 62% of a full stride, overlapping the opposite stance. */
const defaults: Required<GaitControls> = {
  speed: 1.2,
  cadence: 1.9,
  width: 0.16,
  lift: 0.085,
  stance: 0.62,
  heading: 0,
  swing: 0.4,
  limp: 0,
  load: 0,
  slope: 0,
  stepHeight: 0,
  stepDepth: 0.35,
};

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
  const t = ease(swing),
    path = mix(start, end, t);
  // Clear a higher tread before crossing its edge. On a descent the same
  // profile runs backwards. Separate toe-off and heel preparation from lift.
  const rise = end[1] - start[1];
  const ramp = c.stepHeight === 0 ? t : ease(rise > 0 ? 2 * swing : 2 * swing - 1);
  const wave = Math.sin(Math.PI * swing) ** 2;
  const lift = wave * c.lift * (1 - 0.32 * sign * c.limp);
  const pitch = 0.28 * Math.sin(2 * Math.PI * swing) * wave * Math.sign(c.speed);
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
  const run = clamp((0.56 - c.stance) / 0.18);
  const crouch =
    0.012 +
    0.049 * s * s +
    run * (0.11 - 0.135 * s * s) +
    0.025 * c.load +
    0.026 * c.limp * lateral;
  const offset: V = [(0.051 - 0.027 * run) * leg * lateral, -leg * crouch, 0];
  const rotations: Record<string, V> = {
    hips: [0, 0.096 * s, 0.032 * lateral],
    spine: [0.035 + 0.1 * run + 0.08 * c.load + 0.19 * c.slope, -0.121 * s, -0.054 * lateral],
    chest: [0.026 * c.load, -0.067 * s, -0.017 * lateral],
    neck: [-0.021 - 0.065 * run, 0.076 * s, 0.03 * lateral],
  };
  for (const side of ["left", "right"] as const) {
    const sign = side === "left" ? 1 : -1;
    // The elbow trails the arm by ~7% of one stride. A loaded or limping
    // actor reduces swing amplitude without freezing the shoulder girdle.
    const swing = sign * s * c.swing * (1 - 0.46 * c.load - 0.25 * sign * c.limp);
    rotations[side + "Shoulder"] = [0, -0.035 * s, sign * (0.025 + 0.025 * run)];
    rotations[side + "UpperArm"] = [0.06 + 0.3 * run - swing, 0, 0.035 * sign];
    rotations[side + "Forearm"] = [
      -0.18 - 0.82 * run - 0.14 * sign * Math.sin(Math.PI * phase - 0.44),
      0,
      0,
    ];
    rotations[side + "Hand"] = [0.04 * sign * lateral, 0, -0.062 * sign];
  }
  return { offset, rotations };
}
