import { stagger, type Duet } from "./duet-staging";
import { arm, join, shift, step } from "./exchanges-phrases";

const volley = 0.945;
const high = join(
  volley,
  "left",
  [0.19, 0.241, 1.49],
  [0.34, 0.232, 1.17, 0, 0.134],
  [0.51, 0.13, 1.07],
  [0.66, 0.23, 1.23, 0, 0.166],
  [0.78, 0.214, 1.42],
);
const low = join(
  volley,
  "right",
  [0.19, -0.21, 1.14, 0, 0.163],
  [0.345, -0.197, 1.13],
  [0.515, -0.251, 1.33, 0, 0.162],
  [0.655, -0.302, 1.43],
  [0.78, -0.214, 1.42],
);

const bridge = 0.994;
const pivot = join(
  bridge,
  "right",
  [0.245, -0.203, 1.22],
  [0.395, -0.254, 1.485],
  [0.576, -0.102, 1.575, 0.043],
  [0.724, -0.248, 1.19],
  [0.867, -0.252, 1.14, 0, 0.119],
);

const stairs = 1.006;
const rise = join(
  stairs,
  "left",
  [0.205, 0.206, 0.979],
  [0.38, 0.24, 1.204, 0.054],
  [0.544, 0.229, 1.38, 0.119],
  [0.694, 0.246, 1.596, 0.168],
  [0.847, 0.23, 1.39, 0.092, 0.167],
);

const relay = 0.976;
const catchLeft = join(
  relay,
  "left",
  [0.197, 0.192, 1.216],
  [0.327, 0.224, 1.465],
  [0.46, 0.256, 1.1, 0, 0.147],
);
const catchRight = join(
  relay,
  "right",
  [0.396, -0.178, 1.147, 0, 0.169],
  [0.513, -0.218, 1.291],
  [0.683, -0.196, 1.49],
  [0.84, -0.247, 1.175, 0, 0.145],
);

/** Palm meetings, shifting support, and changes of initiative. Independent
 * requests share only authored timing and a common rehearsal plane. */
export const contacts: readonly Duet[] = [
  {
    id: "exchange-volley",
    name: "Five-count hand volley",
    description:
      "A high check drops below the elbows. The rhythm doubles back up and stops with both pairs of palms together.",
    expected: [
      "The four single touches alternate sides and levels.",
      "Both pairs close on the last beat, then spring apart.",
    ],
    duration: 3.16,
    seed: 4110,
    mark: [0, volley, Math.PI],
    events: [
      { id: "high", time: 0.19 * 3.16 },
      { id: "low", time: 0.51 * 3.16 },
      { id: "stop", time: 0.78 * 3.16 },
    ],
    tracks: [
      ...stagger(0.183, 0.151),
      ...shift(
        [0.18, 0.065, 0.085, 0.054, 0.085, -0.243],
        [0.34, -0.073, 0.168, 0.016, 0.175, 0.237],
        [0.5, 0.085, 0.227, 0.064, 0.22, -0.237],
        [0.64, -0.061, 0.111, 0.059, 0.076, 0.211],
        [0.774, 0.019, 0.078, 0.081, 0.134, 0],
        [0.893, 0.034, 0.207, -0.085, 0.065, -0.135],
      ),
      ...high.lead,
      ...low.lead,
    ],
    partner: [
      ...stagger(0.172, -0.169),
      ...shift(
        [0.205, -0.051, 0.093, 0.028, 0.103, 0.173],
        [0.332, 0.078, 0.154, 0.072, 0.183, -0.219],
        [0.541, -0.066, 0.247, 0.041, 0.186, 0.176],
        [0.67, 0.078, 0.091, 0.06, 0.124, -0.168],
        [0.792, -0.02, 0.124, 0.068, 0.108, 0.053],
        [0.91, -0.05, 0.152, -0.054, 0.083, 0.274],
      ),
      ...high.partner,
      ...low.partner,
    ],
  },
  {
    id: "exchange-drawbridge",
    name: "Hinge under a raised palm",
    description:
      "An arm swings up into a high bind. One performer hinges forward on a single leg while the partner sinks and fans the free arm wide.",
    expected: [
      "The joined palms rise above both shoulders.",
      "One foot trails the tilting body and plants before the hands part.",
    ],
    duration: 3.48,
    seed: 4111,
    mark: [0, bridge, Math.PI],
    events: [
      { id: "bind", time: 0.245 * 3.48 },
      { id: "tilt", time: 0.576 * 3.48 },
      { id: "lower", time: 0.724 * 3.48 },
    ],
    tracks: [
      ...step(
        3.48,
        "left",
        [0.31, 0.188, -0.089],
        [0.417, 0.272, -0.224, 0.258],
        [0.564, 0.404, -0.543, 0.542, 0.405, 0.545],
        [0.668, 0.249, -0.216, 0.211],
        [0.711, 0.186, -0.133],
      ),
      ...shift(
        [0.142, 0.061, 0.159, -0.055, 0.092, -0.26],
        [0.247, -0.081, 0.123, 0.039, 0.139, 0.332],
        [0.407, -0.121, 0.068, 0.014, 0.284, 0.091],
        [0.574, -0.145, 0.062, -0.04, 0.445, 0.11, -0.077],
        [0.73, -0.104, 0.224, -0.019, 0.156, 0.213],
        [0.868, 0.058, 0.124, -0.072, 0.067, -0.21],
      ),
      ...pivot.lead,
      ...arm(
        "left",
        [0.164, 1.29, 1.28],
        [0.319, 0.39, 1.23],
        [0.557, -0.29, 0.245, 0.26, 1.5, 0.087],
        [0.748, 0.36, 0.969, 0.29, 0.562, 0.23],
      ),
    ],
    partner: [
      ...stagger(0.223, 0.127),
      ...shift(
        [0.215, 0.104, 0.16, 0.049, 0.263, -0.193],
        [0.406, 0.061, 0.114, 0.027, 0.051, -0.219],
        [0.568, 0.052, 0.196, -0.012, 0.091, -0.148, -0.219],
        [0.71, 0.122, 0.287, -0.022, 0.105, -0.204],
        [0.875, -0.076, 0.128, 0.014, 0.21, 0.255],
      ),
      ...pivot.partner,
      ...arm(
        "right",
        [0.261, 0.84, 1.9],
        [0.408, 0.174, 0.64, 0.295, 1.074, 0.18],
        [0.552, -0.2, 0.188, 0.154, 1.84, 0.112],
        [0.748, 0.68, 1.56],
        [0.91, 1.26, 0.453, -0.152],
      ),
    ],
  },
  {
    id: "exchange-staircase",
    name: "From a low bind to full height",
    description:
      "Two players catch a low palm. One drives up a step as the other gives ground, carrying the contact up past eye level.",
    expected: [
      "The shared contact climbs over half a metre.",
      "Both moving feet replant farther along the stage before release.",
    ],
    duration: 3.32,
    seed: 4112,
    mark: [0, stairs, Math.PI],
    events: [
      { id: "low", time: 0.205 * 3.32 },
      { id: "step", time: 0.475 * 3.32 },
      { id: "lift", time: 0.694 * 3.32 },
    ],
    tracks: [
      ...step(
        3.32,
        "left",
        [0.287, 0.183, -0.118],
        [0.402, 0.225, 0.04, 0.219],
        [0.498, 0.203, 0.259, 0.159],
        [0.581, 0.164, 0.38],
      ),
      ...shift(
        [0.198, 0.043, 0.36, 0.058, 0.257, -0.283],
        [0.388, -0.076, 0.236, 0.103, 0.206, -0.281],
        [0.555, 0.022, 0.139, 0.183, 0.169, -0.207],
        [0.697, 0.117, 0.093, 0.218, 0.184, -0.185],
        [0.82, 0.096, 0.155, 0.143, 0.079, 0.027],
        [0.92, 0.065, 0.12, 0.112, 0.152, 0.21],
      ),
      ...rise.lead,
      ...arm(
        "right",
        [0.17, 1.02, 1.68],
        [0.411, 0.41, 1.16, 0.313, 0.705],
        [0.685, -0.239, 0.575, 0.31, 1.147, 0.113],
        [0.893, 0.914, 1.43],
      ),
    ],
    partner: [
      ...step(
        3.32,
        "right",
        [0.312, -0.198, 0.076],
        [0.491, -0.263, -0.123, 0.232],
        [0.637, -0.173, -0.391],
      ),
      ...shift(
        [0.224, -0.087, 0.341, 0.034, 0.186, 0.217],
        [0.428, 0.069, 0.197, -0.047, 0.143, 0.28],
        [0.56, 0.019, 0.114, -0.124, 0.142, 0.174],
        [0.689, -0.051, 0.099, -0.16, 0.109, 0.157],
        [0.818, -0.064, 0.173, -0.205, 0.049, -0.1],
        [0.925, -0.031, 0.132, -0.147, 0.037, 0.026],
      ),
      ...rise.partner,
      ...arm(
        "left",
        [0.183, 0.404, 0.55, 0.71, 0.69, 0.211],
        [0.444, 0.75, 1.92],
        [0.666, 1.88, 0.824, 0.64, 0.496, 0.118],
        [0.838, 1.316, 0.49, 0.717, 0.943, 0.203],
      ),
    ],
  },
  {
    id: "exchange-ricochet",
    name: "Rebound on alternate knees",
    description:
      "A raised knee and palm stop together. The lead plants on a new mark and the opposite pair of limbs answers across the gap.",
    expected: [
      "The lead ankle lifts on the first contact.",
      "On the second contact the partner answers with the opposite screen-side knee.",
    ],
    duration: 3.68,
    seed: 4113,
    mark: [0, relay, Math.PI],
    events: [
      { id: "first", time: 0.327 * 3.68 },
      { id: "second", time: 0.683 * 3.68 },
    ],
    tracks: [
      ...step(
        3.68,
        "left",
        [0.144, 0.16, 0.097],
        [0.236, 0.235, 0.08, 0.346],
        [0.33, 0.174, 0.224, 0.708, 0.111, 0.657],
        [0.416, 0.231, 0.042, 0.367],
        [0.49, 0.198, -0.172],
      ),
      ...shift(
        [0.136, -0.107, 0.166, 0.03, 0.199, -0.226],
        [0.327, -0.131, 0.057, 0.028, 0.121, -0.196, -0.09],
        [0.49, -0.025, 0.177, 0.03, 0.14, 0.024],
        [0.561, -0.045, 0.185, 0.067, 0.219, 0.284],
        [0.688, -0.083, 0.097, 0.065, 0.117, 0.23],
        [0.835, 0.064, 0.171, -0.074, 0.054, -0.184],
      ),
      ...catchLeft.lead,
      ...catchRight.lead,
    ],
    partner: [
      ...step(
        3.68,
        "left",
        [0.482, 0.19, -0.131],
        [0.576, 0.276, -0.018, 0.419],
        [0.68, 0.185, 0.198, 0.666, 0.184, 0.774],
        [0.752, 0.208, 0.169, 0.413],
        [0.825, 0.172, 0.179],
      ),
      ...shift(
        [0.174, -0.086, 0.186, 0.041, 0.195, 0.237],
        [0.351, -0.073, 0.082, 0.054, 0.156, 0.262],
        [0.482, -0.084, 0.178, 0.038, 0.186, -0.146],
        [0.534, -0.123, 0.124, 0.072, 0.204, -0.277],
        [0.68, -0.132, 0.055, 0.027, 0.127, -0.225, -0.116],
        [0.821, 0.036, 0.198, -0.045, 0.146, 0.154],
      ),
      ...catchLeft.partner,
      ...catchRight.partner,
    ],
  },
];
