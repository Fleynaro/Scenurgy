import type { MotionTrack, MotionValue } from "@scenurgy/asset-sdk";
import { actor, arc, face, fit, grip, reach, world } from "./authoring";
import { accent, carriage, stagger, supports, travel, type Duet } from "./duet-staging";

/** One jump, in seconds and rehearsal metres. Translate along local +Z or
 * yaw about the vertical. A shared flight interval keeps ground contacts
 * independent of the weighted shape made in the air. */
interface Jump {
  /** Total take duration in seconds. */
  duration: number;
  /** Mid-air time as a fraction of the whole take. */
  centre: number;
  /** Time off both feet in seconds. */
  flight: number;
  /** Fraction of full knee tuck between zero and one. */
  tuck: number;
  /** Additional spread per ankle at the apex, metres. */
  split: number;
  /** Signed forward travel between floor marks, metres. */
  distance?: number;
  /** Turn between launch and landing, radians. */
  yaw?: number;
}

/** @param jump - Authored flight and body shape.
 * @returns The same time base for the root and both ankles. A parabola
 * through the launch and landing heights approximates ballistic travel
 * on the reference body. The squat and recoil are outside that interval.
 * A finite set of linear keys preserves speed through the top, unlike a
 * series of eased pauses. All curves become editable SDK data at import. */
export function leap({
  duration,
  centre,
  flight,
  tuck,
  split,
  distance = 0,
  yaw = 0,
}: Jump): MotionTrack[] {
  const half = flight / (2 * duration),
    lift = centre - half,
    land = centre + half;
  // Eleven airborne samples bound the chord error below 6 mm for the
  // longest (0.66 s) flight. Include the apex for exact marker seeking.
  const knots = Array.from({ length: 11 }, (_, i) => i / 10);
  const start = lift - 0.185,
    load = lift - 0.085,
    sink = land + 0.084,
    finish = land + 0.25;
  const height = -0.064,
    sole = 0.076;
  const leadIn = distance * 0.092;
  /** @param approach - Displacement before, during and at the end of compression.
   * @param airborne - Value at a fraction of the flight.
   * @param recovery - Displacement at deepest recoil and the final pose.
   * @returns One bounded normalized curve with no duplicate endpoint. */
  const path = (
    approach: readonly [number, number],
    airborne: (u: number) => number,
    recovery: readonly [number, number],
  ): MotionValue => ({
    ease: "linear",
    keys: [
      [start, approach[0]],
      [load, approach[1]],
      ...knots.map((u) => [lift + (land - lift) * u, airborne(u)] as const),
      [sink, recovery[0]],
      [finish, recovery[1]],
    ],
  });
  const rise = path(
    [-0.048, -0.243],
    (u) => height + 0.5 * 9.81 * flight ** 2 * u * (1 - u),
    [-0.249, -0.065],
  );
  const advance = path([0, -0.038 * distance], (u) => leadIn + u * (distance - 2 * leadIn), [
    distance + leadIn * 0.32,
    distance,
  ]);
  const spin = arc([lift, 0], [land, yaw]);
  const tracks: MotionTrack[] = [travel([0, rise, advance], [0, spin, 0])];
  for (const side of ["left", "right"] as const) {
    const s = side === "left" ? 1 : -1;
    // Actor-space offsets cancel vertical compression and the forward
    // weight shift on the floor. While airborne the feet follow the hips.
    const x = path(
      [s * 0.145, s * 0.145],
      (u) => s * (0.145 + split * Math.sin(Math.PI * u) ** 2),
      [s * 0.145, s * 0.145],
    );
    const y = path(
      [sole + 0.048, sole + 0.243],
      (u) => sole - height + tuck * 0.486 * Math.sin(Math.PI * u) ** 2,
      [sole + 0.249, sole + 0.065],
    );
    const z = path(
      [0, 0.038 * distance],
      (u) => leadIn * (2 * u - 1) + tuck * 0.013 * Math.sin(Math.PI * u) ** 2,
      [-leadIn * 0.32, 0],
    );
    // Separate contact windows name only the supported intervals. The
    // rotated landing mark is fixed on stage even for a half-turn.
    const pole: [number, number, number] = [s * (0.127 + split), 0, 1];
    tracks.push(
      reach(side + "Flight", side + "Foot", fit(actor(x, y, z)), {
        turn: [accent(lift, centre, land, 0, 0.295), s * 0.112, 0],
        pole,
      }),
      reach(side + "Launch", side + "Foot", fit(world(s * 0.145, sole, 0)), {
        priority: 1,
        contact: true,
        duration: duration * lift,
        turn: [0, s * 0.112, 0],
        pole,
      }),
      reach(
        side + "Land",
        side + "Foot",
        fit(world(s * 0.145 * Math.cos(yaw), sole, distance - s * 0.145 * Math.sin(yaw))),
        {
          priority: 1,
          contact: true,
          start: duration * land,
          turn: [0, yaw + s * 0.112, 0],
          pole,
        },
      ),
    );
  }
  return tracks;
}

const vault = {
  duration: 2.52,
  centre: 0.49,
  flight: 0.66,
  tuck: 0.97,
  split: 0.234,
  distance: 1.924,
};
const skip = { duration: 2.36, centre: 0.5, flight: 0.54, tuck: 0.54, split: 0.1 };
const twist = {
  duration: 2.72,
  centre: 0.435,
  flight: 0.59,
  tuck: 0.72,
  split: 0.018,
  yaw: Math.PI,
};
const halfTurn = {
  ...twist,
  centre: 0.565,
  flight: 0.54,
  tuck: 0.294,
  split: 0.168,
  yaw: -Math.PI,
};

/** A low arm sweep opens into a V. The forward runner has a longer backswing
 * than the vertical jumper.
 * @param centre - Normalized apex time.
 * @param span - Upper-arm abduction in radians at the apex.
 * @returns One airborne silhouette with staggered left and right accents. */
function throwArms(centre: number, span: number): MotionTrack {
  return carriage({
    spine: [
      arc(
        [centre - 0.35, 0.068],
        [centre - 0.208, 0.371],
        [centre, 0.157],
        [centre + 0.19, 0.419],
        [centre + 0.404, 0.047],
      ),
      0,
      -0.026,
    ],
    neck: [-0.121, 0, 0],
    leftUpperArm: [
      arc(
        [centre - 0.35, -0.148],
        [centre - 0.21, 0.684],
        [centre - 0.02, -1.538],
        [centre + 0.204, -0.711],
        [centre + 0.39, -0.094],
      ),
      0,
      accent(centre - 0.232, centre, centre + 0.39, 0.17, span),
    ],
    rightUpperArm: [
      arc(
        [centre - 0.36, -0.124],
        [centre - 0.205, 0.783],
        [centre + 0.002, -1.475],
        [centre + 0.195, -0.589],
        [centre + 0.39, -0.133],
      ),
      0,
      accent(centre - 0.21, centre + 0.022, centre + 0.37, -0.165, -span),
    ],
    leftForearm: [-0.31, 0, 0],
    rightForearm: [-0.41, 0, 0],
  });
}

export const flightStudies: readonly Duet[] = [
  {
    id: "duet-leapfrog",
    name: "Over the folded back",
    description:
      "One tumbler folds low across the runway. The other jumps clean over, spreads both knees and absorbs the landing.",
    expected: [
      "Both feet clear the crouched performer.",
      "The partner waits until the landing to unfold.",
    ],
    duration: vault.duration,
    seed: 1309,
    mark: [-0.178, 1.023, Math.PI / 2],
    events: [{ id: "over", time: vault.centre * vault.duration }],
    tracks: [
      ...leap(vault),
      throwArms(vault.centre, 1.091),
      face({ jawOpen: accent(0.25, 0.49, 0.78, 0.051, 0.448), browInnerUp: 0.36 }),
    ],
    partner: [
      ...stagger(0.194, 0.029),
      travel(
        [
          0,
          arc([0, -0.181], [0.316, -0.551], [0.681, -0.55], [1, -0.112]),
          arc([0, -0.028], [0.3, -0.126], [0.72, -0.126], [1, 0]),
        ],
        [arc([0, 0.056], [0.32, 0.292], [0.659, 0.294], [1, 0]), 0, 0],
      ),
      carriage({
        spine: [arc([0, 0.185], [0.321, 0.759], [0.696, 0.759], [1, 0.077]), 0, 0],
        chest: [arc([0, 0.071], [0.324, 0.624], [0.68, 0.624], [1, 0.025]), 0, 0],
        neck: [arc([0, 0.039], [0.29, 0.261], [0.676, 0.261], [1, -0.024]), 0, 0],
        rightUpperArm: [-0.181, 0, -0.181],
        leftUpperArm: [-0.173, 0, 0.187],
        leftForearm: [-0.93, 0, 0],
        rightForearm: [-0.86, 0, 0],
      }),
      face({ eyeSquintLeft: 0.46, mouthPressLeft: 0.71 }),
    ],
  },
  {
    id: "duet-low-pass",
    name: "Skip over the low pass",
    description:
      "One performer ducks into a floor-level slide. The other springs up, pulling both feet out of its path.",
    expected: [
      "The near ankle travels under the jumping performer.",
      "Both feet are back on the floor before the slider straightens.",
    ],
    duration: skip.duration,
    seed: 1333,
    mark: [1.158, 0.015, 0],
    events: [{ id: "clear", time: 1.18 }],
    tracks: [...leap(skip), throwArms(skip.centre, 1.74), grip("right", 0.26), grip("left", 0.19)],
    partner: [
      travel([
        accent(0.115, 0.509, 0.96, 0, -0.272),
        accent(0.1, 0.517, 0.945, -0.092, -0.55),
        accent(0.135, 0.515, 0.926, 0, -0.096),
      ]),
      reach("post", "leftFoot", fit(world(0.092, 0.076, 0.05)), { contact: true }),
      ...supports(
        "right",
        skip.duration,
        [0.24, -0.217, -0.093],
        [0.84, -0.217, 0.078],
        [0, -0.15, 0],
        [-0.3, 0, 1],
      ),
      reach(
        "pass",
        "rightFoot",
        fit(
          world(
            accent(0.284, 0.499, 0.722, -0.217, -1.074),
            accent(0.32, 0.502, 0.693, 0.076, 0.184),
            arc([0.24, -0.093], [0.322, -0.256], [0.647, 0.258], [0.84, 0.078]),
          ),
        ),
        { pole: [-0.3, 0, 1], turn: [0, accent(0.25, 0.496, 0.84, -0.15, -1.24), 0] },
      ),
      carriage({
        spine: [
          accent(0.2, 0.49, 0.918, 0.082, 0.574),
          -0.144,
          accent(0.193, 0.48, 0.868, 0, 0.368),
        ],
        leftUpperArm: [-0.319, 0, accent(0.172, 0.454, 0.82, 0.195, 1.394)],
        rightUpperArm: [accent(0.13, 0.532, 0.84, -0.106, -1.61), 0, -0.536],
        leftForearm: [-0.236, 0, 0],
        rightForearm: [-0.49, 0, 0],
        neck: [-0.194, -0.35, 0],
      }),
    ],
  },
  {
    id: "duet-corkscrew",
    name: "Counterturns in flight",
    description:
      "The near jumper coils and twists through half a turn. The partner follows with a wider turn in the opposite direction.",
    expected: [
      "The first jumper peaks while the second is still rising.",
      "The pair land facing away with their arms open.",
    ],
    duration: twist.duration,
    seed: 1488,
    mark: [1.374, 0.156, 0],
    events: [
      { id: "first", time: twist.centre * twist.duration },
      { id: "second", time: halfTurn.centre * twist.duration },
    ],
    tracks: [
      ...leap(twist),
      carriage({
        spine: [0.157, arc([0, 0], [0.254, -0.378], [0.405, 0.318], [0.63, -0.104], [1, 0]), 0],
        leftUpperArm: [
          -0.922,
          0,
          arc([0, 0.287], [0.238, 1.23], [0.428, 0.161], [0.652, 1.51], [1, 0.31]),
        ],
        rightUpperArm: [
          -0.784,
          0,
          arc([0, -0.28], [0.25, -0.96], [0.438, -0.227], [0.644, -1.26], [1, -0.204]),
        ],
        leftForearm: [accent(0.22, 0.429, 0.61, -0.292, -1.291), 0, 0],
        rightForearm: [accent(0.241, 0.451, 0.661, -0.262, -1.546), 0, 0],
      }),
      grip("left", accent(0.21, 0.407, 0.67, 0.13, 0.51)),
    ],
    partner: [...leap(halfTurn), throwArms(0.56, 1.516), grip("right", 0.25)],
  },
  {
    id: "duet-counterbalance",
    name: "Two wings, one balance",
    description:
      "The inside palms touch. Each dancer tilts away from the centre and lifts an outer leg, one after the other.",
    expected: [
      "Both palms stay together during the two balances.",
      "A long extension follows the first dancer’s bent-knee shape.",
    ],
    mark: [0.994, 0, 0],
    duration: 4.08,
    seed: 3200,
    events: [
      { id: "join", time: 1.02 },
      { id: "separate", time: 3.06 },
    ],
    tracks: [
      ...balance(1, 0.439, 0.628, 0.423),
      carriage({
        spine: [0.132, 0.135, accent(0.207, 0.477, 0.818, 0, 0.392)],
        rightUpperArm: [-0.246, 0, accent(0.199, 0.468, 0.87, -0.224, -2.181)],
        rightForearm: [-0.215, 0, 0],
        neck: [-0.054, 0.324, -0.155],
      }),
      face({ mouthSmileLeft: 0.38, browInnerUp: 0.27 }),
    ],
    partner: [
      ...balance(-1, 0.603, 0.743, 0.498),
      carriage({
        spine: [0.09, -0.077, accent(0.264, 0.625, 0.85, 0, -0.304)],
        leftUpperArm: [-0.181, 0, accent(0.257, 0.604, 0.835, 0.25, 1.346)],
        leftForearm: [-0.212, 0, 0],
        neck: [0.017, -0.39, 0.112],
      }),
      face({ eyeSquintRight: 0.21, mouthSmileRight: 0.47 }),
    ],
  },
  {
    id: "duet-rock-back",
    name: "Rock onto the shoulders",
    description:
      "Two seated athletes tuck onto their backs in a wave. One comes upright as the second is still curled above the mat.",
    expected: [
      "The ankles rise above the shoulders at different times.",
      "Both athletes roll back onto their seats.",
    ],
    duration: 3.27,
    seed: 3372,
    mark: [1.047, -0.175, -0.14],
    events: [
      { id: "first", time: 1.1772 },
      { id: "second", time: 1.9293 },
    ],
    tracks: rock(0.36, 0.212),
    partner: rock(0.59, -0.197),
  },
  {
    id: "duet-roll-relay",
    name: "A rolling escape",
    description:
      "A prone performer rolls sideways across the mat. The second waits for the lane to open and rolls into the vacated space.",
    expected: [
      "The leader rolls onto their back while the partner is still face down.",
      "The second performer finishes where the first started.",
    ],
    duration: 3.74,
    seed: 3320,
    mark: [-1.141, -0.061, 0],
    events: [
      { id: "first", time: 1.122 },
      { id: "second", time: 2.618 },
    ],
    tracks: roll(0.3, 0.051),
    partner: roll(0.7, -0.062),
  },
];

/** @param sign - +1 for an inside left palm, −1 for an inside right palm.
 * @param peak - Phase of the single-leg extension.
 * @param reachX - Reach of the free ankle to the outside in metres.
 * @param lift - Height of that ankle in metres at full extension.
 * @returns One supported balance. The two wrists stay 44 mm apart and
 * present opposing pad normals across the common vertical plane. */
function balance(sign: number, peak: number, reachX: number, lift: number): MotionTrack[] {
  const inside = sign === 1 ? "left" : "right",
    outside = sign === 1 ? "right" : "left";
  return [
    travel([
      arc([peak - 0.328, 0], [peak - 0.055, sign * 0.136], [peak + 0.212, sign * 0.136], [1, 0]),
      accent(0.16, peak, 0.864, -0.051, -0.113),
      0,
    ]),
    reach("post", inside + "Foot", fit(world(sign * 0.13, 0.076, 0)), { contact: true }),
    ...supports(
      outside,
      4.08,
      [peak - 0.21, -sign * 0.175, 0],
      [peak + 0.25, -sign * 0.175, 0],
      [0, -sign * 0.243, 0],
      [-sign * 0.387, 0, 1],
    ),
    reach(
      "wing",
      outside + "Foot",
      fit(
        world(
          accent(peak - 0.197, peak, peak + 0.235, -sign * 0.175, -sign * reachX),
          accent(peak - 0.21, peak, peak + 0.25, 0.076, lift),
          accent(peak - 0.188, peak, peak + 0.205, 0, -0.189),
        ),
      ),
      {
        turn: [accent(peak - 0.195, peak, peak + 0.229, 0, 0.495), -sign * 0.243, 0],
        pole: [-sign * 0.387, 0, 1],
      },
    ),
    reach(
      "balance",
      inside + "Hand",
      fit(
        world(
          arc([0, sign * 0.296], [0.25, sign * 0.475], [0.75, sign * 0.475], [1, sign * 0.246]),
          arc([0, 1.033], [0.25, 1.278], [0.54, 1.391], [0.75, 1.275], [1, 0.97]),
          0.146,
        ),
      ),
      { turn: [0, 0, sign * Math.PI], pole: [-sign * 0.225, -1, -0.21] },
    ),
    grip(inside, 0.045, { spread: 0.32 }),
    grip(outside, 0.174, { spread: 0.397 }),
  ];
}

/** @param peak - Normalized instant at the back of the rock.
 * @param bias - Side glance in radians on the recovery.
 * @returns A seated tuck. Raising the pelvis as it moves behind the shoulders
 * keeps the neck clear while the lumbar and thoracic curves round in sequence. */
function rock(peak: number, bias: number): MotionTrack[] {
  const start = peak - 0.31,
    end = peak + 0.351;
  const tilt = accent(start, peak, end, -0.29, -2.199);
  const tuck = accent(start, peak, end, -2.141, -1.756);
  const knee = accent(start, peak, end, 2.321, 2.171);
  return [
    travel(
      [
        0,
        arc(
          [start, -0.808],
          [peak - 0.097, -0.803],
          [peak, -0.648],
          [peak + 0.104, -0.8],
          [end, -0.808],
        ),
        accent(start, peak, end, 0, -0.416),
      ],
      [tilt, 0, 0],
    ),
    carriage({
      spine: [
        arc([start, 0.258], [peak - 0.12, 0.481], [peak, 0.23], [peak + 0.11, 0.526], [end, 0.258]),
        0,
        0,
      ],
      chest: [accent(start, peak, end, 0.053, 0.212), 0, 0],
      neck: [accent(start, peak, end, 0.049, 0.408), accent(peak, end, 1, 0, bias), 0],
      leftThigh: [tuck, 0, 0.121],
      rightThigh: [tuck, 0, -0.132],
      leftShin: [knee, 0, 0],
      rightShin: [knee, 0, 0],
      leftFoot: [0.115, 0, 0],
      rightFoot: [0.109, 0, 0],
      leftUpperArm: [accent(start, peak, end, -1.212, -0.337), 0, 0.46],
      rightUpperArm: [accent(start, peak + 0.03, end, -1.167, -0.405), 0, -0.456],
      leftForearm: [-0.334, 0, 0],
      rightForearm: [-0.25, 0, 0],
    }),
    grip("left", 0.165),
    grip("right", 0.236),
    face({
      jawOpen: accent(start, peak, end, 0.04, 0.287),
      eyeSquintLeft: accent(start, peak, end, 0, 0.754),
    }),
  ];
}

/** @param middle - Fraction of the take when the chest faces up.
 * @param glance - Signed local head tilt in radians.
 * @returns One full side roll. Pitch the long axis onto +Z and roll about
 * that axis. The shoulder silhouette needs additional height at each side
 * contact. Travel and rise share the roll angle rather than a second clock. */
function roll(middle: number, glance: number): MotionTrack[] {
  const samples = Array.from({ length: 25 }, (_, i) => i / 24);
  /** @param sample - Scalar displacement or rotation at one eased phase.
   * @returns A linear approximation to the continuous surface path. */
  const curve = (sample: (phase: number) => number): MotionValue => ({
    ease: "linear",
    keys: samples.map((u) => [middle + 0.46 * (u - 0.5), sample(u * u * (3 - 2 * u))]),
  });
  /** @param u - Eased rolling phase. @returns Clockwise angle about +Z, in radians. */
  const angle = (u: number) => -2 * Math.PI * u;
  return [
    travel(
      [
        curve((u) => 1.141 * u),
        curve((u) => -0.767 + 0.019 * Math.cos(angle(u)) + 0.108 * Math.sin(angle(u)) ** 2),
        0,
      ],
      [Math.PI / 2, 0, curve(angle)],
    ),
    carriage({
      leftUpperArm: [-3.056, 0, 0.064],
      rightUpperArm: [-3.04, 0, -0.062],
      leftForearm: [-0.153, 0, 0],
      rightForearm: [-0.188, 0, 0],
      spine: [0, accent(middle - 0.18, middle, middle + 0.167, 0, -0.086), 0],
      head: [0.036, glance, 0],
      neck: [-0.061, accent(middle - 0.201, middle - 0.139, middle, 0, -0.298), 0],
      leftThigh: [accent(middle - 0.184, middle - 0.076, middle, -0.018, -0.173), 0, 0],
      leftShin: [accent(middle - 0.185, middle - 0.097, middle, 0.031, 0.429), 0, 0],
      rightThigh: [accent(middle, middle + 0.081, middle + 0.158, -0.02, -0.15), 0, 0],
      rightShin: [accent(middle, middle + 0.123, middle + 0.199, 0.043, 0.372), 0, 0],
      leftFoot: [0.912, 0, 0],
      rightFoot: [0.941, 0, 0],
    }),
    grip("left", 0.123),
    grip("right", 0.181),
    face({
      eyeBlinkRight: accent(middle - 0.166, middle, middle + 0.174, 0, 0.93),
      eyeBlinkLeft: accent(middle - 0.191, middle, middle + 0.152, 0, 0.95),
    }),
  ];
}
