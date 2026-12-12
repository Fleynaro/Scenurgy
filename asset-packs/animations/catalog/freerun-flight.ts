import type { MotionPath, MotionTrack } from "@scenurgy/asset-sdk";
import { arc, flow, fit, group, paint, prop, reach, world } from "./authoring";
import { accent } from "./duet-staging";
import { body, flight, plants, pose, sides } from "./stunt-tracks";
import { arms, deck, effort, legs } from "./freerun-tracks";

/** @param seconds - Take duration. The middle 32 percent is free flight.
 * @param depth - Forward displacement in reference metres.
 * @param level - Target deck height in reference metres.
 * @param turn - Body rotation, XYZ radians measured around the pelvis.
 * @param heading - Final yaw in radians, also applied to the landing stance.
 * @returns Foot locks and a gravity arc with compressions on either end.
 * Reserve 25 mm of extension at each release for the horizontal lead of
 * the hips. A short fade blends the free-leg pose into each planted chain. */
function bound(
  seconds: number,
  depth: number,
  level = 0,
  turn?: MotionPath,
  heading = 0,
): MotionTrack[] {
  const rise = flight(0.32 * seconds, 0.32, 0.64, -0.025, level - 0.025);
  if (typeof rise !== "object" || !("keys" in rise)) throw Error("Expected sampled flight");
  const advance = flow(
    [0, 0],
    [0.2, -0.05],
    [0.32, depth * 0.05],
    [0.64, depth * 0.95],
    [0.74, depth + 0.05],
    [1, depth],
  );
  const height = flow(
    [0, -0.035],
    [0.21, -0.25],
    ...rise.keys,
    [0.73, level - 0.26],
    [1, level - 0.04],
  );
  return [
    body([0, height, advance], turn),
    ...plants("start", { duration: 0.32 * seconds + 0.038, fadeOut: 0.08 }),
    ...sides.map(([side, s]) =>
      reach(
        side + "Catch",
        side + "Foot",
        fit(
          world(s * 0.11 * Math.cos(heading), level + 0.076, depth - s * 0.11 * Math.sin(heading)),
        ),
        {
          turn: [0, heading, 0],
          hard: true,
          contact: true,
          start: 0.64 * seconds - 0.038,
          fadeIn: 0.08,
        },
      ),
    ),
  ];
}

// The shoulders drive up before the legs fold, then check forward travel.
const drive = flow(
  [0, -0.16],
  [0.19, 0.67],
  [0.418, -1.91],
  [0.54, -1.27],
  [0.72, -1.04],
  [1, -0.1],
);
const brace = flow(
  [0, 0.08],
  [0.21, 0.49],
  [0.33, 0.04],
  [0.49, 0.2],
  [0.65, 0.07],
  [0.74, 0.41],
  [1, 0.06],
);
const fold = accent(0.31, 0.48, 0.65, -0.24, -1.73);
const tuck = accent(0.31, 0.48, 0.65, 0.47, 2.16);

export const bounds = group("Freerunning", [
  {
    id: "free-gainer",
    name: "Gainer off the lip",
    description:
      "Throw both arms up, turn backwards while travelling forward and snap open beyond the lip.",
    expected: [
      "The head leads backwards as the hips move forward.",
      "Both ankles unfold past the takeoff strip.",
    ],
    duration: 2.55,
    seed: 3810,
    events: [{ id: "invert", time: 1.224 }],
    props: [
      deck("lip", [0, 0, 0], [0.74, 0.032, 0.5], paint.amber),
      deck("mat", [0, 0, 1.04], [0.94, 0.045, 0.82]),
    ],
    tracks: [
      ...bound(2.55, 1.04, 0, [
        flow([0.305, 0], [0.39, -1.15], [0.48, -Math.PI], [0.57, -5.13], [0.655, -2 * Math.PI]),
        0,
        0,
      ]),
      pose({
        ...legs(fold, tuck, 0.14),
        ...arms(
          flow(
            [0, 0],
            [0.18, 0.67],
            [0.32, -2.21],
            [0.46, -0.48],
            [0.57, -0.58],
            [0.73, -1.24],
            [1, -0.15],
          ),
          0.32,
          -0.51,
        ),
        spine: [brace, 0, 0],
        neck: [accent(0.34, 0.48, 0.66, -0.12, 0.27), 0, 0],
      }),
      ...effort(0.44),
    ],
  },
  {
    id: "free-stag",
    name: "Stag leap across the channel",
    description:
      "Split the legs fore and aft, hook the front heel beneath the thigh and reach across the gap with the opposite arm.",
    expected: [
      "The bent leading knee stays ahead of both heels.",
      "The rear leg trails while the right hand reaches forward.",
    ],
    duration: 2.32,
    seed: 3811,
    events: [{ id: "stretch", time: 1.1136 }],
    props: [
      deck("startDeck", [0, 0, -0.09], [0.73, 0.05, 0.66]),
      deck("farDeck", [0, 0, 1.86], [0.73, 0.05, 0.66]),
      deck("channel", [0, 0.004, 0.9], [1.04, 0.03, 1.28], paint.sea),
    ],
    tracks: [
      ...bound(2.32, 1.8),
      pose({
        ...legs(-0.23, 0.46),
        leftThigh: [accent(0.31, 0.46, 0.65, -0.23, -1.94), 0, 0.18],
        leftShin: [accent(0.31, 0.48, 0.65, 0.46, 2.15), 0, 0],
        rightThigh: [accent(0.31, 0.49, 0.65, -0.23, 0.71), 0, -0.16],
        rightShin: [accent(0.31, 0.48, 0.65, 0.46, 0.16), 0, 0],
        ...arms(drive, 0.31, -0.32),
        leftUpperArm: [accent(0.22, 0.48, 0.77, -0.36, 0.85), 0, 0.63],
        spine: [brace, accent(0.2, 0.48, 0.72, 0, 0.37), 0],
        neck: [-0.1, -0.16, 0],
      }),
      ...effort(0.48),
    ],
  },
  {
    id: "free-precision",
    name: "Blind half turn onto a plinth",
    description:
      "Wind up low, bring both knees high, spot the narrow plinth over one shoulder and land facing the start.",
    expected: [
      "The hips rise and turn through half a revolution.",
      "The left ankle finishes to the right of its partner on the high deck.",
    ],
    duration: 2.35,
    seed: 3812,
    events: [
      { id: "spot", time: 1.128 },
      { id: "catch", time: 1.504 },
    ],
    props: [deck("block", [0, 0.42, 1.21], [0.54, 0.42, 0.55], paint.amber)],
    tracks: [
      ...bound(2.35, 1.21, 0.42, [0, arc([0.313, 0], [0.647, Math.PI]), 0], Math.PI),
      pose({
        ...legs(fold, tuck),
        ...arms(drive, 0.38, accent(0.26, 0.46, 0.74, -0.34, -1.29)),
        spine: [brace, flow([0, 0], [0.21, -0.49], [0.4, 0.42], [0.71, -0.11], [1, 0]), 0],
        head: [0, accent(0.19, 0.38, 0.58, 0, 0.71), 0],
      }),
      ...effort(0.7),
    ],
  },
  {
    id: "free-tic-tac",
    name: "Wall rebound into the side lane",
    description:
      "Angle into the wall, plant one foot sideways and drive back out across the lane with the free knee tucked.",
    expected: [
      "The left sole stays on the wall during the change of direction.",
      "The hips recoil past the centre line before the feet settle.",
    ],
    duration: 2.8,
    seed: 3813,
    events: [{ id: "push", time: 1.4 }],
    props: [
      prop("wall", "box", [0.07, 0.38, 0.48], paint.steel, fit(world(1.07, 0.83, 0.78))),
      deck("post", [1.07, 0.64, 0.78], [0.053, 0.64, 0.058], paint.ink),
      deck("target", [-0.43, 0, 1.5], [0.64, 0.05, 0.6]),
    ],
    tracks: [
      body([
        flow(
          [0, 0],
          [0.17, -0.06],
          [0.28, 0.07],
          [0.48, 0.51],
          [0.56, 0.42],
          [0.72, -0.37],
          [0.81, -0.46],
          [1, -0.43],
        ),
        flow(
          [0, -0.04],
          [0.18, -0.24],
          [0.28, -0.02],
          [0.4, 0.24],
          [0.49, 0.16],
          [0.59, 0.29],
          [0.72, -0.02],
          [0.8, -0.27],
          [1, -0.04],
        ),
        flow([0, 0], [0.28, 0.074], [0.5, 0.74], [0.72, 1.43], [1, 1.5]),
      ]),
      ...plants("drive", { duration: 0.82, fadeOut: 0.09 }),
      ...plants("catch", { start: 1.98, fadeIn: 0.09 }, -0.43, 0, 1.5),
      pose({
        ...legs(accent(0.28, 0.5, 0.72, -0.24, -1.49), accent(0.28, 0.5, 0.72, 0.48, 1.87)),
        leftThigh: [-0.24, 0, accent(0.28, 0.48, 0.72, 0.08, 0.87)],
        leftShin: [accent(0.28, 0.48, 0.72, 0.48, 1.21), 0, 0],
        spine: [brace, 0, accent(0.26, 0.5, 0.77, 0, 0.42)],
        head: [0, flow([0, 0.37], [0.35, 0.43], [0.5, -0.66], [1, 0]), 0],
        ...arms(-0.5, 0.25, -0.47),
        rightUpperArm: [-0.43, 0, accent(0.2, 0.48, 0.8, -0.19, -1.54)],
      }),
      reach("wallPlant", "leftFoot", fit(world(0.959, 0.83, 0.77)), {
        turn: [0, 0, Math.PI / 2],
        start: 0.97,
        duration: 0.86,
        fadeIn: 0.26,
        fadeOut: 0.26,
        contact: true,
        hard: true,
      }),
      ...effort(0.54),
    ],
  },
]);
