import type {
  MotionPath,
  MotionPreset,
  MotionRequest,
  MotionSide,
  MotionTrack,
  MotionValue,
  MotionVec,
} from "@scenurgy/asset-sdk";
import { arc, fit, fractions, grip, group, paint, prop, reach, world } from "./authoring";

/** The same clock and editorial markers drive both takes. All movement stays
 * local to each performer's floor mark, including their world-space pins. */
export type Duet = Omit<MotionPreset, "category" | "request"> &
  Pick<MotionRequest, "duration" | "seed" | "tracks" | "events"> & {
    /** Partner's floor coordinates in rehearsal metres and yaw in radians. */
    mark: readonly [x: number, z: number, yaw: number];
    /** Independent score, with time zero and duration shared by both actors. */
    partner: readonly MotionTrack[];
  };

/** @param studies - Two independently editable sets of SDK tracks per take.
 * @param category - Browser grouping, independent of body and prop tracks.
 * @returns Plain requests. No cross-actor reads or feedback loops are needed
 * to place the same cue in the two performers' different reference frames. */
export function pairs(studies: readonly Duet[], category = "Stunt duets"): readonly MotionPreset[] {
  return group(
    category,
    studies.map(({ mark: [x, z, yaw], partner, ...lead }) => ({
      ...lead,
      props: [
        {
          ...prop("partner", "actor", [1, 1, 1], paint.sea, fit(world(x, 0, z)), [0, yaw, 0]),
          actor: {
            version: 1 as const,
            duration: lead.duration,
            seed: lead.seed + 1,
            tracks: partner,
            ...(lead.events && { events: lead.events }),
          },
        },
      ],
    })),
  );
}

/** @param move - Pelvis displacement from bind in rehearsal metres.
 * @param turn - Rotation about the pelvis, XYZ radians.
 * @returns One scaled root track, preserving the solver's stance correction. */
export const travel = (move: MotionPath, turn?: MotionPath): MotionTrack => ({
  kind: "root",
  id: "transfer",
  move: fractions(move),
  relative: true,
  ...(turn && { turn }),
});

/** @param rotations - Local XYZ radians at the named joints.
 * @returns A free pose below the performer’s independently constrained limbs. */
export const carriage = (rotations: Readonly<Record<string, MotionPath>>): MotionTrack => ({
  kind: "pose",
  id: "carriage",
  rotations,
});

/** @param half - Half the support width.
 * @param step - Left ankle depth, with the right as far behind the origin.
 * @returns Staggered, planted feet in the 1.76 m rehearsal frame. The sole
 * reaches the floor with the ankle pivot at 76 mm. */
export function stagger(half: number, step: number): MotionTrack[] {
  return (["left", "right"] as const).map((side, i) => {
    const s = i === 0 ? 1 : -1;
    return reach(side + "Plant", side + "Foot", fit(world(s * half, 0.076, s * step)), {
      contact: true,
      turn: [0, s * 0.15, 0],
    });
  });
}

/** @param side - Arm reaching forward.
 * @param at - Scaled wrist path in stage metres before partner placement.
 * @param curl - Finger closure, from open to fully folded.
 * @returns An upright palm presenting its pad to the other performer. The
 * bind palm normal points inward along X. Opposite yaw brings each to +Z. */
export function palm(side: MotionSide, at: MotionPath, curl: MotionValue): MotionTrack[] {
  const s = side === "left" ? 1 : -1;
  return [
    reach(side + "Palm", side + "Hand", fit(world(...at)), {
      turn: [-Math.PI, (s * Math.PI) / 2, 0],
      pole: [s * 0.74, -1, -0.44],
    }),
    grip(side, curl, { spread: 0.38 }),
  ];
}

/** @param from - Normalized beginning of the weight shift.
 * @param peak - Normalized full extension.
 * @param end - Normalized return to rest.
 * @param rest - Starting and finishing value in the channel's units.
 * @param value - Value at peak extension in those units.
 * @returns One asymmetric rise and recovery, holding outside the interval. */
export const accent = (
  from: number,
  peak: number,
  end: number,
  rest: number,
  value: number,
): MotionValue => arc([from, rest], [peak, value], [end, rest]);

/** @param side - Moving ankle.
 * @param duration - Take duration in seconds.
 * @param from - Normalized last stationary phase and initial ground XZ in metres.
 * @param to - Normalized first stationary phase and final ground XZ in metres.
 * @param turn - World orientation at both supported ends, in XYZ radians.
 * @param pole - Optional dimensionless knee preference shared with the swing.
 * @returns Two static contact windows, leaving the moving span unsupported.
 * The swing path remains visible throughout in the editor. */
export function supports(
  side: MotionSide,
  duration: number,
  from: MotionVec,
  to: MotionVec,
  turn: MotionVec = [0, 0, 0],
  pole?: MotionVec,
): MotionTrack[] {
  const lock = { priority: 1, contact: true, turn, ...(pole && { pole }) };
  return [
    reach(side + "Start", side + "Foot", fit(world(from[1], 0.076, from[2])), {
      ...lock,
      duration: duration * from[0],
    }),
    reach(side + "Finish", side + "Foot", fit(world(to[1], 0.076, to[2])), {
      ...lock,
      start: duration * to[0],
    }),
  ];
}
