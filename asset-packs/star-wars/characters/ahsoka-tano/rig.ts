import { previewClips } from "@scenurgy/animations-pack/clips";
import type { AssetRig } from "@scenurgy/asset-sdk";
import type { Draft, Skin, V } from "@scenurgy/asset-sdk/skinned-mesh";

/** Signed anatomical left and right in right-handed +Z-forward bind space. */
export const sides = [1, -1] as const;
export type Side = (typeof sides)[number];
/** @param s - Signed lateral direction. @returns Engine limb prefix. */
export const side = (s: Side) => (s === 1 ? "left" : "right");

/** Millimetres at nominal size. Height runs to the crown, excluding the
 * paired montrals, so their profile never changes stride or eye level. */
export const crown = 1710;

/** @param a - Lower or proximal endpoint. @param b - Opposite endpoint.
 * @param v - Sample, in the same units. @returns Clamped C1 fraction.
 * Descending endpoints are deliberate for the limbs. */
export function ease(a: number, b: number, v: number) {
  const t = Math.max(0, Math.min(1, (v - a) / (b - a)));
  return t * t * (3 - 2 * t);
}

/** @param a - Proximal bone. @param b - Distal bone.
 * @param t - Distal fraction in [0,1]. @returns A normalized blend.
 * Keep rigid spans single-owner even when they share the same chart. */
export function join(a: string, b: string, t: number): Skin {
  return t <= 0
    ? a
    : t >= 1
      ? b
      : [
          [a, 1 - t],
          [b, t],
        ];
}

/** @param y - Elevation in design millimetres. @returns Adjacent torso
 * influences. The collar and exposed neck use the same gradient as cloth. */
export function torso(y: number): Skin {
  if (y < 1020) return join("hips", "spine", ease(940, 1020, y));
  if (y < 1120) return join("spine", "lumbar", ease(1020, 1120, y));
  if (y < 1250) return join("lumbar", "chest", ease(1120, 1250, y));
  if (y < 1420) return join("chest", "neck", ease(1360, 1420, y));
  if (y < 1461) return join("neck", "cervical", ease(1420, 1461, y));
  return join("cervical", "head", ease(1461, 1530, y));
}

/** The upper and lower shafts have twist leaves. Use a longer blend on
 * broad hinges than on the wrist. The inner knee must accommodate a
 * longer arc than the elbow, so its gradient extends into the boot.
 * @param s - Anatomical side. @param y - Height in millimetres.
 * @param arm - Select forearm vs shin. @returns A partition of unity with
 * at most four influences, including a clavicle transition above the arm. */
export function limb(s: Side, y: number, arm: boolean): Skin {
  const key = side(s);
  const a = key + (arm ? "UpperArm" : "Thigh"),
    b = key + (arm ? "Forearm" : "Shin");
  const hinge = arm ? 1088 : 516,
    end = arm ? 850 : 85;
  if (arm && y > 1256) return join(a, key + "Shoulder", 0.38 * ease(1256, 1440, y));
  if (!arm && y > 765) return join(a, "hips", ease(765, 1005, y));
  const tip = key + (arm ? "Hand" : "Foot");
  const w = ease(end + 77, end - 49, y);
  if (w === 1) return tip;
  // A little roll at midshaft distributes twisting, tapering to zero
  // before each bend so the elbow and ankle retain a well-defined pivot.
  const radius = arm ? 103 : 153;
  const r =
    0.53 *
    ease(radius, radius + 42, Math.abs(y - hinge)) *
    ease(end + 77, end + 117, y) *
    ease(arm ? 1256 : 765, arm ? 1213 : 705, y);
  if (w > 0) return join(b, tip, w);
  const t = ease(hinge + radius, hinge - radius, y);
  if (t === 0 || t === 1) {
    const bone = t === 0 ? a : b;
    return join(bone, bone + "Roll", r);
  }
  return join(a, b, t);
}

/** Digit length and fore-aft spread along the palm, in millimetres.
 * The thumb starts higher, forward and slightly medial to the index. */
export const digits = [
  ["Thumb", 54, 44],
  ["Index", 74, 27],
  ["Middle", 81, 9],
  ["Ring", 75, -9],
  ["Little", 59, -26],
] as const;
export type Digit = (typeof digits)[number];

/** @param s - Hand side. @param digit - Name, reach and base offset.
 * @param t - Fraction from knuckle to tip. @returns A relaxed finger
 * centre line. The curvature biases the tips inward before grip motion. */
export function finger(s: Side, [name, length, z]: Digit, t: number): V {
  const thumb = name === "Thumb";
  return [
    s * (272 - (thumb ? 17 : 0) - (thumb ? 14 : 11) * t * t),
    (thumb ? 816 : 773) - length * t,
    z + 26 + (thumb ? 16 : 4) * t,
  ];
}

/** @param d - New SDK draft. @param height - Sole-to-crown metres.
 * @returns The Scenurgy humanoid hierarchy and unmodified animation pack
 * clips. Joint coordinates are design landmarks, never imported bind data.
 * The test compares the full parent order to the active character pack. */
export function bind(d: Draft, height: number): AssetRig {
  if (!Number.isFinite(height) || height < 1.5 || height > 1.95)
    throw RangeError("Invalid crown height");
  const k = height / crown;
  /** @param id - Stable joint. @param parent - Earlier joint or root.
   * @param at - Absolute design position, converted exactly once to metres. */
  const put = (id: string, parent: string | null, [x, y, z]: V) => {
    d.joint(id, parent, [x * k, y * k, z * k]);
  };
  // Back of the neck lies slightly behind the rib cage. The head pivot
  // belongs at the base of the skull, well below eye height.
  put("hips", null, [0, 936, -3]);
  put("spine", "hips", [0, 1020, -9]);
  put("lumbar", "spine", [0, 1120, -13]);
  put("chest", "lumbar", [0, 1220, -10]);
  put("neck", "chest", [0, 1408, -10]);
  put("cervical", "neck", [0, 1460, -12]);
  put("head", "cervical", [0, 1514, -10]);
  for (const s of sides) {
    const id = side(s);
    // A small carrying angle provides clearance while allowing the stock
    // sagittal running cycle to swing the arms close to the torso.
    const arm: V = [s * 155, 1364, 0],
      elbow: V = [s * 227, 1088, -10],
      wrist: V = [s * 267, 850, 18];
    const hip: V = [s * 90, 936, -3],
      knee: V = [s * 95, 516, 13],
      ankle: V = [s * 100, 85, -8];
    put(id + "Shoulder", "chest", [s * 42, 1368, -6]);
    put(id + "UpperArm", id + "Shoulder", arm);
    put(id + "Forearm", id + "UpperArm", elbow);
    put(id + "Hand", id + "Forearm", wrist);
    put(id + "Thigh", "hips", hip);
    put(id + "Shin", id + "Thigh", knee);
    put(id + "Foot", id + "Shin", ankle);
    put(id + "Toes", id + "Foot", [s * 100, 27, 105]);
    // Roll nodes must be leaves, so rotating a shaft never shifts its child.
    for (const [bone, p, q] of [
      ["UpperArm", arm, elbow],
      ["Forearm", elbow, wrist],
      ["Thigh", hip, knee],
      ["Shin", knee, ankle],
    ] as const)
      put(id + bone + "Roll", id + bone, [(p[0] + q[0]) / 2, (p[1] + q[1]) / 2, (p[2] + q[2]) / 2]);
  }
  for (const s of sides)
    for (const digit of digits) {
      const id = side(s) + digit[0];
      put(id + "1", side(s) + "Hand", finger(s, digit, 0));
      put(id + "2", id + "1", finger(s, digit, 0.45));
      put(id + "3", id + "2", finger(s, digit, 0.76));
    }
  const joints = d.joints;
  return {
    stature: height,
    joints,
    clips: previewClips(joints),
    channels: [],
    expressions: [],
    focus: {
      joint: joints.findIndex((j) => j.id === "head"),
      at: [0, 1588 * k, 22 * k],
      radius: 206 * k,
    },
  };
}
