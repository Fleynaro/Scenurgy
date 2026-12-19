import type { RigExpression, VertexMorph } from "@scenurgy/asset-sdk";
import { faceChannels } from "@scenurgy/characters-deprecated-pack/kit";
import type { Point, StockRow, Survey } from "./types";

/** Same names and side convention as the installed humanoid. The original mouth
 * has no verifiable independent tongue surface. Do not promise tongueOut. */
export const channels = faceChannels.filter((n) => n !== "tongueOut");
export const speechKeys = [
  { phase: 0, values: {} },
  { phase: 0.1, values: { mouthClose: 1, mouthPressLeft: 0.5, mouthPressRight: 0.5 } },
  { phase: 0.24, values: { jawOpen: 0.8, mouthLowerDownLeft: 0.22, mouthLowerDownRight: 0.22 } },
  { phase: 0.4, values: { jawOpen: 0.39, mouthStretchLeft: 0.39, mouthStretchRight: 0.39 } },
  { phase: 0.56, values: { jawOpen: 0.53, mouthFunnel: 0.74, mouthPucker: 0.45 } },
  { phase: 0.71, values: { jawOpen: 0.16, mouthPucker: 0.91, mouthFunnel: 0.12 } },
  { phase: 0.84, values: { mouthClose: 1, mouthPressLeft: 0.42, mouthPressRight: 0.42 } },
  { phase: 1, values: {} },
] satisfies NonNullable<import("@scenurgy/asset-sdk").MotionClip["faceKeys"]>;
export const expressions: RigExpression[] = [
  {
    label: "Sadness",
    values: {
      browInnerUp: 0.95,
      browDownLeft: 0.2,
      browDownRight: 0.2,
      mouthFrownLeft: 0.94,
      mouthFrownRight: 0.94,
      mouthShrugLower: 0.33,
      eyeSquintLeft: 0.16,
      eyeSquintRight: 0.16,
    },
  },
  {
    label: "Surprise",
    values: {
      eyeWideLeft: 0.86,
      eyeWideRight: 0.86,
      browInnerUp: 0.8,
      browOuterUpLeft: 0.72,
      browOuterUpRight: 0.72,
      jawOpen: 0.65,
      mouthFunnel: 0.25,
    },
  },
  {
    label: "Anger",
    values: {
      browDownLeft: 0.9,
      browDownRight: 0.9,
      eyeSquintLeft: 0.35,
      eyeSquintRight: 0.35,
      noseSneerLeft: 0.24,
      noseSneerRight: 0.24,
      mouthPressLeft: 0.53,
      mouthPressRight: 0.53,
    },
  },
  { label: "Blink", values: { eyeBlinkLeft: 1, eyeBlinkRight: 1 } },
  {
    label: "Smile",
    values: {
      mouthSmileLeft: 0.76,
      mouthSmileRight: 0.76,
      cheekSquintLeft: 0.22,
      cheekSquintRight: 0.22,
    },
  },
  { label: "Jaw open", values: { jawOpen: 0.91 } },
  { label: "Speech: O", values: { jawOpen: 0.5, mouthFunnel: 0.77, mouthPucker: 0.32 } },
  {
    label: "Speech: M",
    values: { jawOpen: 0.15, mouthClose: 1, mouthPressLeft: 0.5, mouthPressRight: 0.5 },
  },
  { label: "Looking left", values: { eyeLookOutLeft: 1, eyeLookInRight: 1 } },
  {
    label: "Concerned",
    values: {
      browInnerUp: 0.68,
      browDownLeft: 0.39,
      browDownRight: 0.39,
      mouthFrownLeft: 0.42,
      mouthFrownRight: 0.42,
    },
  },
  { label: "Wink", values: { eyeBlinkLeft: 1, mouthSmileLeft: 0.65 } },
];
const clamp = (x: number) => Math.max(0, Math.min(1, x));
const smooth = (x: number) => {
  const a = clamp(x);
  return a * a * (3 - 2 * a);
};
const bell = (x: number, s: number) => Math.exp(-(x * x) / (2 * s * s));
type Effects = Map<string, Point>;
type Knot = readonly [number, number];
/** Piecewise-linear curves follow the real wet-line edges, unlike an oval
 * painted over an assumed sphere. The outer and inner eye corners are anchors. */
const upper: Knot[] = [
    [20, 319],
    [30, 313],
    [42, 307],
    [58, 310],
    [70, 317],
  ],
  lower: Knot[] = [
    [20, 319],
    [24, 322],
    [38, 324],
    [55, 324],
    [65, 322],
    [70, 317],
  ];
function line(knots: Knot[], u: number) {
  if (u <= knots[0]![0]) return knots[0]![1];
  for (let i = 1; i < knots.length; i++) {
    const a = knots[i - 1]!,
      b = knots[i]!;
    if (u <= b[0]) return a[1] + ((b[1] - a[1]) * (u - a[0])) / (b[0] - a[0]);
  }
  return knots[knots.length - 1]![1];
}
/** Source chart distances, not texture pixels: one landmark unit equals
 * 1/368 source units. All values are evaluated on original vertex identity;
 * paint charts and split corners therefore follow exactly the same motion.
 * @param s private source rig, used for jaw hinge and upper/lower lip identity
 * @param row source surface @param first welded island @param i source index */
function coefficients(s: Survey, row: StockRow, first: number, i: number): Effects {
  const out: Effects = new Map(),
    [x, y, z] = row.positions[i]!,
    sx = (x + 0.0034) * 368,
    u = Math.abs(sx),
    v = 410 - (y - 6.001) * 368;
  const side = sx > 0 ? "Left" : "Right",
    sign = sx > 0 ? 1 : -1;
  const add = (id: string, a: number, b: number, c: number) => {
    if (Math.abs(a) + Math.abs(b) + Math.abs(c) > 1e-7) out.set(id, [a, b, c]);
  };
  const inEye = row.id === "head_mouth_eyes" && first >= 57;
  if (inEye) {
    // Move the two interior corneal samples in their tangent plane while the
    // four outside vertices keep the white inside its measured orbital pocket.
    const middle = bell(u - 46, 11) * bell(v - 315, 8),
      slope = -sign * (0.19 + 0.45 * clamp((u - 20) / 50));
    for (const [name, h, up] of [
      ["In", -sign * 0.033, 0],
      ["Out", sign * 0.033, 0],
      ["Up", 0, 0.023],
      ["Down", 0, -0.021],
    ] as const)
      add("eyeLook" + name + side, h * middle, up * middle, slope * h * middle);
    // The original eyes are shallow caps, not complete eyeballs. Beneath
    // fully closed lids withdraw the cap behind the moving wet line.
    add("eyeBlink" + side, 0, 0, -0.043);
    return out;
  }
  const interior = row.id === "head_mouth_eyes";
  if (!interior && (row.id !== "head" || first !== 0)) return out;
  const bones = new Map<string, number>();
  row.joints[i]!.forEach((j, k) =>
    bones.set(s.joints[j]!, (bones.get(s.joints[j]!) ?? 0) + (row.weights[i]![k] ?? 0)),
  );
  const b = (...ids: string[]) => ids.reduce((sum, id) => sum + (bones.get(id) ?? 0), 0);
  const lowerLip = b("lblip2", "rblip2"),
    upperLip = b("ltlip2", "rtlip2"),
    jaw = b("jaw"),
    front = smooth((z - 0.13) / 0.16);
  const corner = bell(u - 34, 14) * bell(v - 410, 11) * front;
  const oral = bell(u, 32) * bell(v - 411, 15) * front,
    lip = lowerLip + upperLip;
  // For almost coincident lip seam vertices the source weights distinguish
  // the upper lip from the lower one. A coordinate-only test would tear it.
  const lowerSide = lowerLip > upperLip ? 1 : upperLip > lowerLip ? 0 : v > 412 ? 1 : 0;
  const downAmount = interior
    ? clamp(jaw + lowerLip)
    : clamp(
        Math.max(
          jaw + lowerLip,
          lowerSide * lip,
          smooth((v - 416) / 18) * smooth((489 - v) / 39) * front,
        ),
      );
  const hinge = s.binds.jaw!,
    t = 0.32,
    rise = y - hinge[1],
    reach = z - hinge[2],
    dy = ((Math.cos(t) - 1) * rise - Math.sin(t) * reach) * downAmount,
    dz = (Math.sin(t) * rise + (Math.cos(t) - 1) * reach) * downAmount;
  add("jawOpen", 0, dy, dz);
  add("jawForward", 0, 0, 0.037 * downAmount);
  add("jawLeft", 0.033 * downAmount, 0, 0);
  add("jawRight", -0.033 * downAmount, 0, 0);
  const seal = clamp((42 - u) / 12) * bell(v - 411, 10) * front;
  // Product corrective acts only when an opening jaw and closing lips coincide.
  add("jawOpen:mouthClose", 0, -dy * seal, -dz * seal);
  if (interior) return out;
  const l = lowerSide ? 1 : -1;
  add("mouthClose", 0, l * 0.0014 * seal, 0);
  const rim = clamp(lip + oral * 0.44),
    spread = smooth(u / 22);
  add("mouthPucker", -(x + 0.0034) * 0.36 * rim, 0, 0.05 * rim);
  add("mouthFunnel", -(x + 0.0034) * 0.19 * rim, -l * 0.02 * rim, 0.036 * rim);
  add("mouthLeft", 0.036 * oral, 0, 0);
  add("mouthRight", -0.036 * oral, 0, 0);
  for (const [name, owner, dx, dy, dz] of [
    ["mouthRollUpper", 0, 0, -0.009, -0.018],
    ["mouthRollLower", 1, 0, 0.01, -0.019],
    ["mouthShrugUpper", 0, 0, 0.024, 0.009],
    ["mouthShrugLower", 1, 0, 0.024, 0.008],
  ] as const)
    if (lowerSide === owner) add(name, dx * rim, dy * rim, dz * rim);
  const cheek = bell(u - 62, 21) * bell(v - 364, 26) * front,
    smile = corner + 0.16 * oral;
  add("mouthSmile" + side, sign * 0.028 * smile, 0.045 * smile + 0.006 * cheek, -0.009 * smile);
  add("mouthFrown" + side, sign * 0.006 * corner, -0.039 * corner, 0);
  add("mouthDimple" + side, sign * 0.008 * corner, 0.008 * corner, -0.026 * corner);
  add("mouthStretch" + side, sign * 0.042 * corner, -0.006 * corner, 0);
  add(
    "mouthPress" + side,
    -sign * 0.007 * rim * spread,
    l * 0.003 * rim * spread,
    -0.013 * rim * spread,
  );
  if (lowerSide)
    add("mouthLowerDown" + side, sign * 0.006 * rim * spread, -0.038 * rim * spread, 0);
  else add("mouthUpperUp" + side, sign * 0.006 * rim * spread, 0.035 * rim * spread, 0.006 * rim);
  add("cheekPuff", sign * 0.025 * cheek, 0, 0.054 * cheek);
  add("cheekSquint" + side, sign * 0.006 * cheek, 0.031 * cheek, 0.018 * cheek);
  const nose = bell(u - 18, 12) * bell(v - 376, 12) * front;
  add("noseSneer" + side, sign * 0.004 * nose, 0.026 * nose, 0.009 * nose);
  const brow = bell(v - 291, 12) * bell(u - 46, 37) * front,
    inner = brow * bell(u - 18, 16),
    outer = brow * smooth((u - 18) / 42);
  add("browInnerUp", 0, 0.039 * inner, 0.002 * inner);
  add("browDown" + side, -sign * 0.011 * brow, -0.032 * brow, 0.006 * brow);
  add("browOuterUp" + side, sign * 0.002 * outer, 0.043 * outer, 0.004 * outer);
  if (u >= 19 && u <= 72 && v >= 290 && v <= 341 && z > 0.31) {
    const a = line(upper, u),
      b = line(lower, u),
      gap = (b - a) / 368,
      up = v < (a + b) / 2;
    // Match both wet edges at 82% of their separation; arc forward over
    // the ocular cap, then gently decay the deformation into the upper fold.
    const w = up ? Math.exp(-Math.max(0, a - v) / 7) : Math.exp(-Math.max(0, v - b) / 8);
    const shift = up ? -0.855 * gap : 0.18 * gap;
    const crest = Math.sin(Math.PI * clamp((u - 20) / 50));
    add("eyeBlink" + side, 0, w * shift, 0.014 * w * crest);
    add("eyeSquint" + side, 0, w * gap * (up ? -0.2 : 0.29), 0.006 * w * crest);
    add("eyeWide" + side, 0, w * gap * (up ? 0.31 : -0.1), -0.004 * w * crest);
  }
  return out;
}
/** Build truly sparse additive metre-space deltas before Babylon skinning.
 * Triangle soup duplicates are intentionally assigned by source index. */
export function facialMorphs(
  s: Survey,
  row: StockRow,
  first: number,
  faces: readonly number[],
  metre: number,
): VertexMorph[] {
  if (!(row.id === "head" && first === 0) && row.id !== "head_mouth_eyes") return [];
  const table = new Map<string, { v: number[]; d: number[] }>(),
    cache = new Map<number, Effects>();
  faces.forEach((source, local) => {
    let changes = cache.get(source);
    if (!changes) {
      changes = coefficients(s, row, first, source);
      cache.set(source, changes);
    }
    for (const [key, xyz] of changes) {
      let t = table.get(key);
      if (!t) {
        t = { v: [], d: [] };
        table.set(key, t);
      }
      t.v.push(local);
      t.d.push(...xyz.map((a) => a * metre));
    }
  });
  return [...table].map(([key, t]) => {
    const [channel, modulator] = key.split(":");
    return {
      channel: channel!,
      ...(modulator ? { modulator } : {}),
      vertices: new Uint32Array(t.v),
      deltas: new Float32Array(t.d),
    };
  });
}
