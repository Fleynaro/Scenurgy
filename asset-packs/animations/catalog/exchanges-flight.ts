import type { MotionPath, MotionTrack } from "@scenurgy/asset-sdk";
import { arc, face, flow } from "./authoring";
import { leap } from "./duet-aerial";
import { accent, carriage, stagger, type Duet } from "./duet-staging";
import { jump } from "./stunt-aerials";
import { arm, shift, step } from "./exchanges-phrases";

/** Flight attitude of one leg [hip flexion, knee bend, spread] in radians. */
type Shape = readonly [number, number, number];

/** @param left - Left leg at full extension or tuck.
 * @param right - Right leg at its slightly later peak.
 * @param lean - Forward spinal bend in flight in radians.
 * @param twist - Axial pre-rotation and recovery around the vertical.
 * @returns A free airborne pose for a flight from phase .32 to .62. Keep
 * near-neutral legs at the edges for the shared jump's foot IK blend. */
function shape(left: Shape, right: Shape, lean: number, twist = 0): MotionTrack[] {
  /** @param peak - Local apex phase. @param sign - Anatomical side.
   * @param angles - Leg attitude. @returns Mirrored local bone channels. */
  const leg = (
    peak: number,
    sign: number,
    [hip, knee, spread]: Shape,
  ): Record<string, MotionPath> => {
    const side = sign > 0 ? "left" : "right";
    return {
      [side + "Thigh"]: [
        accent(0.305, peak, 0.64, -0.15, -hip),
        0,
        accent(0.302, peak, 0.642, 0, sign * spread),
      ],
      [side + "Shin"]: [accent(0.3, peak, 0.641, 0.3, knee), 0, 0],
      [side + "Foot"]: [accent(0.311, peak, 0.627, -0.108, 0.176), 0, 0],
    };
  };
  return [
    carriage({
      ...leg(0.457, 1, left),
      ...leg(0.488, -1, right),
      spine: [
        flow(
          [0, 0.104],
          [0.216, 0.365],
          [0.325, 0.057],
          [0.47, lean],
          [0.625, 0.099],
          [0.727, 0.419],
          [1, 0.088],
        ),
        arc([0, -0.103], [0.22, -twist], [0.407, twist], [0.68, -twist * 0.54], [1, 0.07]),
        0,
      ],
      neck: [accent(0.295, 0.464, 0.646, -0.095, lean * 0.28), 0, 0],
    }),
    face({
      jawOpen: accent(0.249, 0.493, 0.751, 0.07, 0.447),
      browDownRight: 0.671,
      eyeSquintLeft: 0.389,
    }),
  ];
}

/** Staged airborne reactions. The moving bases, free limbs and opposition
 * all share normalized cues without introducing a new runtime operation. */
export const flights: readonly Duet[] = [
  {
    id: "exchange-backlash",
    name: "A double push and a flying recoil",
    description:
      "Two hands flash out. The partner throws both arms up and skips backwards, landing before the lead takes a long chasing step.",
    expected: [
      "The recoil lifts both feet after the first gesture.",
      "The chase begins after the partner lands.",
    ],
    duration: 3.16,
    seed: 4130,
    mark: [0, 1.208, Math.PI],
    events: [
      { id: "push", time: 0.276 * 3.16 },
      { id: "recoil", time: 0.432 * 3.16 },
      { id: "chase", time: 0.785 * 3.16 },
    ],
    tracks: [
      ...step(
        3.16,
        "left",
        [0.589, 0.163, 0.082],
        [0.691, 0.216, 0.297, 0.223],
        [0.808, 0.171, 0.576],
      ),
      ...shift(
        [0.136, -0.057, 0.242, -0.086, 0.272, 0.286],
        [0.277, 0.074, 0.124, 0.178, 0.307, -0.052],
        [0.41, 0.111, 0.134, 0.057, 0.13, -0.331],
        [0.562, -0.119, 0.18, 0.074, 0.148, 0.256],
        [0.713, -0.054, 0.184, 0.192, 0.245, -0.259],
        [0.817, 0.084, 0.235, 0.301, 0.291, -0.457],
        [0.908, 0.039, 0.151, 0.253, 0.138, -0.194],
        [1, 0.014, 0.102, 0.294, 0.102, -0.124],
      ),
      ...arm(
        "left",
        [0.138, 0.641, 1.95, -0.085, 0.181, 0.165],
        [0.276, 1.732, 0.135, 0.097, 0.144, 0.06],
        [0.392, 1.346, 0.408, 0.213, 0.344, 0.162],
        [0.567, 0.419, 1.817],
        [0.783, 1.492, 0.401, 0.325],
        [0.894, 0.885, 1.412],
      ),
      ...arm(
        "right",
        [0.125, 0.721, 1.844, -0.156, 0.225, 0.187],
        [0.294, 1.587, 0.214, 0.056, 0.192, 0.053],
        [0.447, 0.542, 1.295, 0.374, 0.721, 0.241],
        [0.68, 0.924, 1.632],
        [0.809, 0.024, 1.177, 0.131, 0.643],
      ),
    ],
    partner: [
      ...leap({
        duration: 3.16,
        centre: 0.432,
        flight: 0.512,
        tuck: 0.551,
        split: 0.047,
        distance: -0.816,
      }),
      carriage({
        spine: [
          flow([0, 0.084], [0.209, 0.141], [0.433, -0.314], [0.609, 0.437], [0.881, 0.146]),
          0.109,
          0,
        ],
        neck: [accent(0.272, 0.458, 0.621, 0.01, 0.218), -0.149, 0],
      }),
      ...arm(
        "left",
        [0.244, 0.648, 1.907],
        [0.434, 2.416, 0.169, 0.354, 0.637, 0.073],
        [0.618, 0.942, 0.511, 0.4, 1.093, 0.183],
        [0.781, 0.881, 1.63],
      ),
      ...arm(
        "right",
        [0.233, 0.617, 1.816],
        [0.414, 1.879, 0.334, 0.62, 0.823, 0.108],
        [0.573, 0.545, 0.61, 0.278, 1.047, 0.246],
        [0.7, 1.243, 1.04],
        [0.813, 0.841, 1.432],
      ),
      face({ jawOpen: accent(0.216, 0.396, 0.681, 0.048, 0.613), browInnerUp: 0.463 }),
    ],
  },
  {
    id: "exchange-windmill",
    name: "A turning leap over a low feint",
    description:
      "A sweeping hand draws the lead into a full airborne turn. The partner stays low as one arm unfolds, then rises into the landing.",
    expected: [
      "The jumper shows their back in midair while the partner is low.",
      "The free arm unfurls before the feet return to the ground.",
    ],
    duration: 2.48,
    seed: 4131,
    mark: [0, 1.244, Math.PI],
    events: [
      { id: "draw", time: 0.219 * 2.48 },
      { id: "turn", time: 0.47 * 2.48 },
      { id: "open", time: 0.617 * 2.48 },
    ],
    tracks: [
      ...jump(2.48, 0.32, 0.62, 0.064, [0, arc([0.267, 0], [0.673, Math.PI * 2]), 0]),
      ...shape([1.421, 1.974, 0.136], [0.404, 1.176, 0.276], 0.167, 0.209),
      ...arm(
        "left",
        [0.216, 0.244, 0.816, 0.28, 0.843],
        [0.439, 0.721, 1.962, -0.236],
        [0.594, 0.246, 0.308, 0.195, 1.392, 0.17],
        [0.748, 0.62, 1.165],
      ),
      ...arm(
        "right",
        [0.209, 1.143, 1.236],
        [0.393, 0.55, 1.937],
        [0.506, 0.735, 1.684],
        [0.648, 1.582, 0.243, 0.526],
        [0.768, 1.214, 0.84, -0.338],
      ),
    ],
    partner: [
      ...stagger(0.237, 0.184),
      ...shift(
        [0.196, -0.093, 0.191, 0.146, 0.271, 0.424],
        [0.294, 0.067, 0.197, 0.114, 0.236, 0.608],
        [0.446, 0.142, 0.419, -0.082, 0.57, 0.344, -0.169],
        [0.588, -0.021, 0.494, -0.158, 0.753, -0.086],
        [0.704, -0.137, 0.365, -0.111, 0.485, -0.248, 0.235],
        [0.842, -0.036, 0.131, 0.055, 0.17, -0.358],
      ),
      ...arm(
        "left",
        [0.244, 0.236, 0.756, 0.227, 0.827],
        [0.455, 0.634, 1.684],
        [0.644, 0.261, 0.751, 0.377, 0.917],
        [0.856, 1.091, 1.37],
      ),
      ...arm(
        "right",
        [0.136, 1.045, 0.935, 0.707],
        [0.222, 1.41, 0.274, 0.128],
        [0.304, 1.055, 0.516, -0.47],
        [0.554, 0.542, 1.737],
        [0.836, 1.137, 1.476],
      ),
    ],
  },
  {
    id: "exchange-jackknife",
    name: "Pike and staggered retreat",
    description:
      "The lead snaps into a double pike. The partner springs away just as the heels extend, then plants a fraction later and reaches back.",
    expected: [
      "Both heels swing forward together while the torso folds.",
      "The lead touches down first and stays low until the partner lands.",
    ],
    duration: 2.32,
    seed: 4132,
    mark: [0, 1.311, Math.PI],
    events: [
      { id: "pike", time: 0.461 * 2.32 },
      { id: "retreat", time: 0.579 * 2.32 },
      { id: "catch", time: 0.645 * 2.32 },
    ],
    tracks: [
      ...jump(2.32, 0.32, 0.62, 0.446),
      ...shape([1.647, 0.178, 0.114], [1.664, 0.162, 0.113], 0.696),
      ...arm(
        "left",
        [0.203, -0.418, 0.381, 0.324, 0.553],
        [0.338, 0.731, 0.617],
        [0.468, 1.531, 0.225, 0.321, 0.175, 0.177],
        [0.693, 0.433, 0.239, 0.701, 1.073, 0.219],
        [0.812, 0.771, 1.449],
      ),
      ...arm(
        "right",
        [0.218, -0.473, 0.238, 0.346, 0.594],
        [0.474, 1.576, 0.226, 0.325, 0.166, 0.159],
        [0.656, 0.409, 0.182, 0.619, 1.178, 0.148],
        [0.852, 0.804, 1.371],
      ),
    ],
    partner: [
      ...leap({
        duration: 2.32,
        centre: 0.579,
        flight: 0.532,
        tuck: 0.349,
        split: 0.137,
        distance: -0.729,
      }),
      carriage({
        spine: [
          flow([0, 0.083], [0.329, 0.13], [0.508, -0.25], [0.785, 0.439], [1, 0.119]),
          -0.116,
          0.072,
        ],
        neck: [-0.077, 0.087, 0],
      }),
      ...arm(
        "left",
        [0.25, 0.686, 1.927],
        [0.491, 0.162, 0.428, 0.523, 1.737, 0.047],
        [0.723, 0.749, 0.704, 0.615, 0.842, 0.169],
        [0.879, 1.29, 0.482, 0.063],
      ),
      ...arm(
        "right",
        [0.309, 0.81, 1.732],
        [0.522, -0.137, 0.269, 0.631, 1.698, 0.127],
        [0.698, 0.515, 0.731, 0.481, 0.964],
        [0.875, 0.817, 1.665],
      ),
      face({ jawOpen: accent(0.314, 0.46, 0.765, 0.12, 0.47), eyeSquintRight: 0.54 }),
    ],
  },
  {
    id: "exchange-skyline",
    name: "Crossing silhouettes in the air",
    description:
      "Two airborne players trade opposing silhouettes. One leg reaches through the gap under a lifted knee as the other pair of legs opens sideways.",
    expected: [
      "Both players leave the floor together.",
      "The extended ankles pass at different heights and retract before landing.",
    ],
    duration: 2.38,
    seed: 4133,
    mark: [-0.269, 1.574, Math.PI],
    events: [
      { id: "open", time: 0.422 * 2.38 },
      { id: "cross", time: 0.478 * 2.38 },
      { id: "land", time: 0.672 * 2.38 },
    ],
    tracks: [
      ...jump(2.38, 0.32, 0.62, 0.219),
      ...shape([1.854, 0.211, 0.166], [0.458, 1.863, 0.945], -0.22, -0.163),
      ...arm(
        "left",
        [0.215, 0.314, 1.479],
        [0.458, 0.257, 0.49, 0.661, 1.294, 0.258],
        [0.65, 0.616, 1.244],
        [0.777, 0.961, 1.536],
      ),
      ...arm(
        "right",
        [0.198, 0.357, 0.831, 0.514, 0.535],
        [0.463, 1.424, 0.739, 0.354],
        [0.672, 0.695, 0.852, 0.785, 0.816],
        [0.86, 1.127, 1.026],
      ),
    ],
    partner: [
      ...jump(2.38, 0.32, 0.62, 0.095),
      ...shape([1.325, 0.209, 0.088], [1.676, 2.139, 0.836], 0.203, 0.125),
      ...arm(
        "left",
        [0.209, 0.655, 1.47],
        [0.457, 0.319, 0.437, 0.191, 1.51, 0.063],
        [0.728, 0.845, 1.492],
      ),
      ...arm(
        "right",
        [0.19, 0.144, 0.696, 0.236, 0.814],
        [0.467, 2.036, 0.608, 0.487, 0.24, 0.152],
        [0.677, 0.415, 0.449, 0.575, 1.219, 0.113],
        [0.814, 0.681, 1.591],
      ),
    ],
  },
  {
    id: "exchange-escape",
    name: "A backward somersault out of reach",
    description:
      "The partner vaults backwards into a tight tuck. The lead swipes through the space left behind, follows a step and stops short.",
    expected: [
      "The partner inverts and travels backwards.",
      "The reaching hand follows after the tuck and both land facing each other.",
    ],
    duration: 2.72,
    seed: 4134,
    mark: [0, 1.308, Math.PI],
    events: [
      { id: "compress", time: 0.23 * 2.72 },
      { id: "invert", time: 0.471 * 2.72 },
      { id: "follow", time: 0.762 * 2.72 },
    ],
    tracks: [
      ...step(
        2.72,
        "right",
        [0.458, -0.153, -0.121],
        [0.612, -0.238, 0.225, 0.225],
        [0.765, -0.226, 0.553],
      ),
      ...shift(
        [0.174, -0.051, 0.139, 0.097, 0.154, 0.352],
        [0.314, 0.105, 0.225, 0.087, 0.264, -0.449],
        [0.474, 0.124, 0.153, 0.016, -0.267, -0.36],
        [0.624, 0.081, 0.171, 0.184, 0.031, 0.136],
        [0.765, -0.028, 0.251, 0.298, 0.352, 0.474],
        [0.857, -0.161, 0.286, 0.219, 0.263, 0.555],
        [0.927, -0.086, 0.171, 0.223, 0.152, 0.316],
        [1, -0.054, 0.112, 0.279, 0.104, 0.151],
      ),
      ...arm(
        "left",
        [0.193, 0.535, 1.468],
        [0.328, 1.481, 0.453, 0.343],
        [0.51, 1.694, 0.456, 0.473, 0.111, 0.239],
        [0.707, 0.516, 0.791, 0.664, 0.916, 0.256],
        [0.865, 0.646, 1.318],
      ),
      ...arm(
        "right",
        [0.173, 1.496, 0.432, 0.213],
        [0.356, 0.716, 1.585],
        [0.538, 1.173, 1.253, 0.446],
        [0.754, 1.523, 0.224, 0.298],
        [0.859, 1.126, 0.68, -0.344],
      ),
    ],
    partner: [
      ...jump(2.72, 0.32, 0.62, -0.743, [
        flow([0.275, 0], [0.369, -0.832], [0.475, -Math.PI], [0.584, -5.56], [0.675, -Math.PI * 2]),
        0,
        0,
      ]),
      ...shape([1.846, 2.114, 0.105], [1.816, 2.163, 0.126], 0.495),
      ...arm(
        "left",
        [0.169, -0.534, 0.356, 0.309, 0.458],
        [0.315, 1.828, 0.357],
        [0.472, 0.681, 1.149],
        [0.647, 1.278, 0.341, 0.477, 0.713, 0.178],
        [0.802, 0.754, 1.432],
      ),
      ...arm(
        "right",
        [0.192, -0.374, 0.46, 0.445, 0.532],
        [0.323, 1.715, 0.423],
        [0.497, 0.684, 1.214],
        [0.617, 1.087, 0.263, 0.642, 0.719, 0.128],
        [0.811, 0.72, 1.493],
      ),
    ],
  },
];
