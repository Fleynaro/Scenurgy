import type {
  MotionPath,
  MotionPreset,
  MotionProp,
  MotionRequest,
  MotionSide,
  MotionTarget,
  MotionTrack,
  MotionValue,
  MotionVec,
  MotionWindow,
} from "@scenurgy/asset-sdk";

/** Catalog authoring only. These expressions are evaluated once on import,
 * never inside sampling. Each result is ordinary, editable SDK data. */
type Cue = Extract<MotionTrack, { kind: "speech" }>["cues"][number];
type Study = Omit<MotionPreset, "category" | "request"> & Omit<MotionRequest, "version">;

/** @param category - Display group. @param studies - Complete authored inputs.
 * @returns Plain scores separated from their human-readable test notes. */
export function group(category: string, studies: readonly Study[]): readonly MotionPreset[] {
  return studies.map(({ id, name, description, expected, ...request }) => ({
    id,
    name,
    description,
    expected,
    category,
    request: { version: 1, ...request },
  }));
}

/** @param keys - [normalized phase, scalar value] pairs, in time order.
 * @returns Eased spans with a rest at each reversal, useful for holds. */
export const arc = (...keys: readonly (readonly [number, number])[]): MotionValue => ({
  keys,
  ease: "smooth",
});

/** @param keys - Ordered [phase, value] guides, phase in [0,1].
 * @returns A continuous-velocity path through intermediate guides with
 * no overshoot at reversals. Use for weight shifts and follow-through. */
export const flow = (...keys: readonly (readonly [number, number])[]): MotionValue => ({
  keys,
  ease: "flow",
});

/** @param values - Samples including both ends. @returns A uniform linear
 * path through the samples. Useful for constant translation and sampling
 * a periodic path without a full stop at every interpolated point. */
export const line = (...values: readonly [number, number, ...number[]]): MotionValue => ({
  keys: values.map((v, i) => [i / (values.length - 1), v]),
  ease: "linear",
});

/** @param path - Position channels authored in reference metres.
 * @returns The same key times and easing with metres converted to fractions
 * of a 1.76 m adult. Apply only to anatomical landmarks and movements. A
 * fixed piece of furniture must stay at its measured stage coordinates. */
export function fractions(path: MotionPath): MotionPath {
  const reference = 1.76;
  const scale = (v: MotionValue): MotionValue => {
    if (typeof v === "number") return v / reference;
    if (v === "auto") return v;
    if ("range" in v) return { range: [v.range[0] / reference, v.range[1] / reference] };
    return { ...v, keys: v.keys.map(([u, x]) => [u, x / reference]) };
  };
  return [scale(path[0]), scale(path[1]), scale(path[2])];
}

/** @param target - Named frame and reference offset.
 * @returns A public relative target. The offset scales on the receiving
 * rig, while parent transforms and the actual prop dimensions stay intact. */
export const fit = (target: MotionTarget): MotionTarget => ({
  ...target,
  at: fractions(target.at),
  relative: true,
});

/** @param at - XYZ in stage metres. @returns A target fixed to the stage. */
export const world = (...at: MotionPath): MotionTarget => ({ space: "world", at });
/** @param at - XYZ in metres in the moving actor frame. @returns A target
 * which can travel independently of the shoulders and spine. */
export const actor = (...at: MotionPath): MotionTarget => ({ space: "actor", at });
/** @param id - Preview frame name. @param at - Offset in its own axes in metres.
 * @returns A local anchor, including the rotation of its parent frame. */
export const local = (id: string, ...at: MotionPath): MotionTarget => ({ space: "prop", id, at });
/** @param id - Joint role. @param at - Offset relative to this joint, in metres.
 * @returns A follower in the joint frame, e.g. a grip or a point by the head. */
export const joint = (id: string, ...at: MotionPath): MotionTarget => ({ space: "joint", id, at });

/** @param id - Local anchor name. @param shape - Preview primitive.
 * @param size - Full XYZ spans in metres. @param color - sRGB hex.
 * @param target - Centre. @param turn - Optional XYZ radians in the target frame.
 * @returns A kinematic preview proxy. No World object or action is created. */
export const prop = (
  id: string,
  shape: MotionProp["shape"],
  size: MotionVec,
  color: string,
  target: MotionTarget,
  turn?: MotionPath,
): MotionProp => ({ id, shape, size, color, target, ...(turn ? { turn } : {}) });

/** Restrict optional overrides to fields allowed for this track kind. */
type Options<K extends MotionTrack["kind"]> = Partial<
  Omit<Extract<MotionTrack, { kind: K }>, "kind" | "id">
>;

/** @param id - Track name. @param endpoint - Wrist or ankle joint.
 * @param target - Desired pivot trajectory. @param controls - Pole, contact
 * and timing settings. @returns One declarative two-segment reach. */
export const reach = (
  id: string,
  endpoint: string,
  target: MotionTarget,
  controls: Options<"reach"> = {},
): MotionTrack => ({
  kind: "reach",
  id,
  joint: endpoint,
  target,
  ...controls,
});
/** @param side - Anatomical side. @param curl - Overall flexion in [0,1].
 * @param controls - Optional digit, spread and envelope overrides.
 * @returns One hand track with a stable name on that side. */
export const grip = (
  side: MotionSide,
  curl: MotionValue,
  controls: Options<"grip"> = {},
): MotionTrack => ({
  kind: "grip",
  id: side + "Digits",
  side,
  curl,
  ...controls,
});
/** @param target - Focus point. @param controls - Head share and timing.
 * @returns A gaze track. */
export const gaze = (target: MotionTarget, controls: Options<"gaze"> = {}): MotionTrack => ({
  kind: "gaze",
  id: "look",
  target,
  ...controls,
});
/** @param channels - ARKit coefficient curves. @param controls - Envelope.
 * @returns A facial layer independent of articulation. */
export const face = (
  channels: Readonly<Record<string, MotionValue>>,
  controls: Partial<MotionWindow> = {},
): MotionTrack => ({
  kind: "face",
  id: "expression",
  channels,
  ...controls,
});
/** @param cues - Time in seconds, viseme and optional normalized emphasis.
 * @param controls - Gesture and envelope. @returns An ordinary speech track. */
export const voice = (
  cues: readonly (readonly [number, Cue["viseme"], number?])[],
  controls: Options<"speech"> = {},
): MotionTrack => ({
  kind: "speech",
  id: "line",
  cues: cues.map(([time, viseme, strength]) => ({
    time,
    viseme,
    ...(strength === undefined ? {} : { strength }),
  })),
  ...controls,
});

/** Planted ankle pivots in a normal standing stance. Heights are relative
 * to the reference adult (1.76 m). At 75 mm the soles just touch the stage.
 * @param z - Foot centre depth in metres at the reference stature.
 * @param width - Ankle spacing in the same frame.
 * @returns Two independent, named constraints, one for each foot. */
export function stance(z = -0.006, width = 0.18): MotionTrack[] {
  return (["left", "right"] as const).map((side, i) =>
    reach(side + "Plant", side + "Foot", fit(world((0.5 - i) * width, 0.075, z)), {
      contact: true,
      hard: true,
      priority: 9,
    }),
  );
}

/** Hand reference points down in bind pose. A negative quarter turn
 * about X makes the fingers point forward along the local +Z axis. */
export const forward: MotionVec = [-Math.PI / 2, 0, 0];
/** @param side - Hand closing around the rail.
 * @param track - Stable reach identifier used for contact inspection.
 * @param rail - A 31 mm diameter grip whose long axis is local Y.
 * @returns An opposed thumb, four curved fingers and a fixed wrist
 * constraint. The palm is 38.5 mm laterally from the axis and the wrist
 * trails it by 45.5 mm at reference stature. Rotate the grip frame, e.g.
 * a quarter turn for an overhand grasp, to carry these offsets with it. */
export function wrap(side: MotionSide, track: string, rail: string): MotionTrack[] {
  return [
    reach(track, side + "Hand", fit(local(rail, side === "left" ? 0.0385 : -0.0385, 0, -0.0455)), {
      contact: true,
      turn: forward,
      hard: true,
    }),
    grip(side, 0.84, { fingers: { Thumb: 0.24, Index: 0.87, Ring: 0.77, Little: 0.71 } }),
  ];
}

/** @param frame - Parent frame centred on a bar running along local X.
 * @param halfSpan - Distance in metres from the centre to either palm.
 * @param color - Rubber finish, sRGB hex.
 * @returns Two 120 mm sleeves. Mirroring the quarter turns puts both
 * palms on top and the thumbs on the inside of a transverse bar. */
export function sleeves(frame: string, halfSpan: number, color: string): MotionProp[] {
  return (["left", "right"] as const).map((side, i) => {
    const sign = 1 - i * 2;
    return prop(
      side + "Rail",
      "cylinder",
      [0.031, 0.12, 0.031],
      color,
      local(frame, halfSpan * sign, 0, 0),
      [0, 0, (sign * Math.PI) / 2],
    );
  });
}

/** Axes and palettes are deliberately independent of prop identity. Use
 * bright accents on moving handles, quieter finishes on static supports. */
export const paint = {
  ink: "#26364d",
  steel: "#73889e",
  ceramic: "#f8ead5",
  teal: "#208b8c",
  amber: "#f5b744",
  coral: "#d8533c",
  wood: "#ac7043",
  sea: "#428dcc",
  mint: "#78cfb6",
  plum: "#855781",
} as const;
