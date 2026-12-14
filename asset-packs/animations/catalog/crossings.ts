import { group } from "./authoring";
import { crossing, meet, pose, type PairMark } from "./crossing-staging";
import type { Key } from "./phrases";

// Shared vocabulary of accents in the actor's own frame. The held colour
// separates stage partners. A high preparation reverses the lean of a
// stretched pose. Opening the free arm counters the shift over either foot.
const open = pose([-0.25, 1.07, 0.32], 0.75, -0.015, 0.085, -0.08),
  up = pose([-0.29, 1.55, 0.28], -0.39, -0.045, 0.12, -0.34),
  wide = pose([-0.51, 1.29, 0.21], 0.33, -0.024, 0.158, -0.42),
  long = pose([-0.13, 1.29, 0.585], 1.54, 0.151, 0.164, 0.34),
  fold = pose([-0.31, 0.86, 0.27], 1.59, -0.095, 0.382, -0.24),
  low = pose([-0.26, 0.93, 0.38], 1.95, 0.054, 0.19, 0.115),
  back = pose([-0.38, 1.37, 0.23], 0.68, -0.152, 0.24, -0.29),
  salute = pose([-0.16, 1.34, 0.34], 0.01, 0, 0.055, 0.09);
// Use the same compact and extended crossings in different order, with
// different approaches, pauses and weight transfer on either side.
const high = meet(1.79, 0.012, 0.86, 0.94, 0.035),
  mid = meet(1.49, -0.028, 1.2, 1.05, -0.041),
  base = meet(1.14, 0.018, 1.54, 1.43, 0.016);

interface Study {
  /** Editor label and direct visual inspection question. */
  name: string;
  /** Stable catalogue identity, never read by the solver. */
  id: string;
  /** Observed action in the preview. */
  description: string;
  /** Rehearsal clock in seconds. */
  duration: number;
  /** Independent stable seed. */
  seed: number;
  /** Ordered whole-take marks including all rendezvous. */
  beats: readonly Key<PairMark>[];
}

const studies: readonly Study[] = [
  {
    id: "sword-salute",
    name: "Salute and clash",
    duration: 3.8,
    seed: 843,
    description:
      "Lift both stage swords in greeting, wheel outwards and meet high before the second player folds away.",
    beats: [
      [0, [open, open]],
      [0.19, [salute, salute]],
      [0.31, [up, wide]],
      [0.47, high],
      [0.6, [wide, back]],
      [0.77, [long, fold]],
      [1, [open, open]],
    ],
  },
  {
    id: "sword-ripples",
    name: "Three travelling crosses",
    duration: 4.1,
    seed: 344,
    description:
      "Pass a descending sequence of three crossed silhouettes from the upper register through the waist.",
    beats: [
      [0, [up, open]],
      [0.205, high],
      [0.31, [back, up]],
      [0.42, mid],
      [0.56, [wide, low]],
      [0.68, base],
      [0.83, [low, back]],
      [1, [salute, open]],
    ],
  },
  {
    id: "sword-bind",
    name: "Lean into the bind",
    duration: 3.6,
    seed: 457,
    description:
      "Hold the blades together, share a long weight transfer, then spring apart in opposite rhythms.",
    beats: [
      [0, [wide, open]],
      [0.26, mid],
      [0.43, meet(1.56, 0.085, 1.03, 1.18, 0.088)],
      [0.64, meet(1.41, -0.087, 1.31, 1.21, -0.079)],
      [0.76, [back, wide]],
      [1, [open, salute]],
    ],
  },
  {
    id: "sword-underpass",
    name: "Under the turning arc",
    duration: 3.35,
    seed: 940,
    description:
      "A low performer rises into a crossing while the other traces a great arc and recovers at the side.",
    beats: [
      [0, [wide, open]],
      [0.19, [up, low]],
      [0.38, [long, fold]],
      [0.52, [wide, back]],
      [0.68, high],
      [0.84, [back, long]],
      [1, [open, open]],
    ],
  },
  {
    id: "sword-reversal",
    name: "Low to high reversal",
    duration: 3.65,
    seed: 192,
    description:
      "Break from a low meeting, mirror an overhead flourish and reverse the lead with a second crossing.",
    beats: [
      [0, [open, wide]],
      [0.13, [low, back]],
      [0.26, base],
      [0.41, [wide, wide]],
      [0.53, [up, up]],
      [0.68, meet(1.75, -0.04, 0.94, 0.85, -0.065)],
      [0.82, [fold, long]],
      [1, [low, open]],
    ],
  },
  {
    id: "sword-echo",
    name: "Delayed double feint",
    duration: 4.45,
    seed: 794,
    description:
      "Trade two empty advances with a late echo, then close the middle and recoil into a shared salute.",
    beats: [
      [0, [open, open]],
      [0.14, [long, back]],
      [0.26, [low, up]],
      [0.4, [fold, long]],
      [0.52, [up, back]],
      [0.64, mid],
      [0.77, [back, back]],
      [1, [salute, salute]],
    ],
  },
  {
    id: "sword-finale",
    name: "Broken rhythm finale",
    duration: 5.3,
    seed: 743,
    description:
      "Two fast beats give way to a deep crouch and an uneven pause before a last high cross and staggered exit.",
    beats: [
      [0, [up, wide]],
      [0.15, high],
      [0.24, [wide, open]],
      [0.34, mid],
      [0.46, [long, fold]],
      [0.57, [low, fold]],
      [0.69, [back, up]],
      [0.8, high],
      [0.91, [wide, back]],
      [1, [open, low]],
    ],
  },
];

/** Each entry remains editable without the helper or catalogue present. */
export const crossings = group(
  "Stage swords",
  studies.map(({ beats, duration, seed, ...labels }) => ({
    ...labels,
    ...crossing(duration, seed, beats),
    expected: [
      "The two coloured faces meet at every marked crossing.",
      "Both wrists move with their handles through preparation and recovery.",
    ],
  })),
);
