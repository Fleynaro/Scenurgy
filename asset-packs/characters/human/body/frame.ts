import { headHeight, type Human } from "../parameters";
import type { Draft, Mesh, Skin, V } from "../mesh";
import { usesStudio } from "../base/edition";
import { traitsOf } from "../../species/traits";

/** Asset +X is the character's left. All limb equations use positive local X
 * outwards. Reflect only at the last conversion, including the winding. */
export type Side = 1 | -1;
/** Index into size-specific sampling recipes. */
export type Level = 0 | 1 | 2;
/** @param side - Outward sign. @returns Stable joint/part prefix. */
export const prefix = (side: Side) => (side === 1 ? "left" : "right");
/** @param a - First endpoint. @param b - Last endpoint. @param t - Fraction.
 * @returns Linear interpolation, also valid for a decreasing interval. */
export const mix = (a: number, b: number, t: number) => a + t * (b - a);
/** @param a - Zero end. @param b - One end. @param x - Evaluation point.
 * @returns Saturated Hermite blend with zero tangent outside its interval. */
export function smooth(a: number, b: number, x: number) {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
}
/** @param x - Distance from a landmark in units of its falloff radius.
 * @returns A local bell-shaped sculpting weight, 1 at the centre. */
export const bell = (x: number) => Math.exp(-x * x);
/** @param a - Proximal joint. @param b - Distal joint. @param t - Distal influence.
 * @returns Exact rigid weights outside the transition and a unit partition inside. */
export function pair(a: string, b: string, t: number): Skin {
  return t <= 0
    ? a
    : t >= 1
      ? b
      : [
          [a, 1 - t],
          [b, t],
        ];
}
/** @param a - Proximal point. @param b - Distal point. @param t - Fraction.
 * @returns An axis sample in the input units. */
export const along = (a: V, b: V, t: number): V => [
  mix(a[0], b[0], t),
  mix(a[1], b[1], t),
  mix(a[2], b[2], t),
];

/** The reference body is 1760 mm high. All sculpting stations and radii below
 * are authored proportions in this frame, not biometric predictions. No
 * rounding of stature, limb lengths or socket coordinates occurs at a LOD.
 * @param p - Admitted proportions.
 * @param legacyRig - Preserve the earlier palette, chosen by the installed pin.
 * @returns Job-local landmarks with a single conversion to asset metres. */
export function frame(p: Human, legacyRig = false) {
  const { fat: f, muscle: m, femininity: w } = p;
  const traits = traitsOf(p);
  const longNeck = traits?.longNeck ?? 0;
  const longArms = traits?.longArms ?? 0;
  const breadth = traits?.broadFrame ?? 0;
  const scale = p.height / 1760;
  /** @param xyz - Reference mm, X positive away from the trunk.
   * @param s - Side, or +1 for an axial point. @returns Asset-space metres. */
  const point = ([x, y, z]: V, s: Side = 1): V => [s * x * scale, y * scale, z * scale];
  // 100 mm of inseam travel changes the remaining trunk length by the
  // opposite amount. The chin stays fixed as the neck lengthens.
  const chin = 1760 - headHeight(p) / scale;
  // The saddle descends a further 26 mm below this station. Placing the
  // nominal fork at 825 leaves an 799 mm inseam at the reference length.
  const crotch = 825 + 100 * (p.legLength - 0.5);
  // Spend up to 120 mm of trunk height on additional exposed neck,
  // beyond the usual 52 mm chin-to-neck-root distance. Even the highest
  // fork (875) and largest head (255.2) leave 457.8 mm for the trunk.
  // One affine map keeps the garment seams, shoulder sockets and spine
  // joints aligned, including the inverse map used for sleeve clearance.
  const rise = (chin - 52 - 120 * longNeck - crotch) / 680;
  /** @param t - Trunk station, from the fork (0) to neck (680).
   * @returns Vertical coordinate in reference millimetres. */
  const y = (t: number) => crotch + t * rise;
  // Half widths in reference mm. The two lean frames start at 292/332 mm
  // across the pelvis and 242/202 mm across the waist. The 20 mm pelvic
  // flare and inward waist shift are independent of the local width pins.
  // Soft tissue fills the waist more than the hips. Muscle broadens the
  // rib cage appreciably more than the waist. A larger chest-size slider
  // affects the front contour in trunkPoint more than the transverse span.
  // A broad frame has 20% additional span at the shoulder and ribs.
  // Decrease the expansion to 16% at the waist and 12% at the pelvis
  // for a stronger shoulder taper without widening every limb equally.
  const span = 1 + 0.2 * breadth;
  const hip = (146 + 20 * w + 46 * f + 12 * m + 38 * (p.hipWidth - 0.5)) * (1 + 0.12 * breadth);
  const waist = (121 - 20 * w + 75 * f + 10 * m + 42 * (p.waistWidth - 0.5)) * (1 + 0.16 * breadth);
  const chest =
    (148 - 18 * w + 35 * f + 24 * m + 17 * (p.chestSize - 0.5) + 24 * (p.shoulderWidth - 0.5)) *
    span;
  // The neck is comparatively insensitive to the fat blend. The centre
  // of the humeral head sits about 18 mm beyond the lean rib cage at the
  // neutral shoulder pin. Deltoid relief is added by the arm chart once.
  // An elongated neck narrows by at most a tenth, leaving room under
  // the unchanged jaw even with a very broad shoulder span.
  const neck = (46 - 7 * w + 11 * m + 8 * f) * (1 - 0.1 * longNeck);
  const shoulder = (168 - 21 * w + 26 * f + 20 * m + 44 * (p.shoulderWidth - 0.5)) * span;
  // Transverse radii, without the anterior muscle relief. A neutral local
  // pin gives a lean 58–68 mm upper arm. Each build slider can add 28 mm
  // to its diameter. Reserve more soft-tissue volume for the thigh than
  // the calf, and vary the extremities by ±12% around their frame size.
  // Preserve the separate hand and foot controls. Muscular radii follow
  // half the rib-cage expansion, so a broad chest can retain slim limbs.
  const girth = 1 + 0.1 * breadth;
  const biceps = (34 - 5 * w + 14 * m + 14 * f + 12 * (p.armSize - 0.5)) * girth;
  const thigh = (67 + 6 * w + 17 * m + 25 * f + 20 * (p.thighSize - 0.5)) * girth;
  const calf = (45 - 2 * w + 12 * m + 10 * f + 16 * (p.calfSize - 0.5)) * girth;
  const hand = 1 - 0.085 * w + 0.24 * (p.handSize - 0.5);
  const foot = 1 - 0.08 * w + 0.24 * (p.footSize - 0.5);
  // Shoulder-to-wrist reach is 567 mm with ±10% variation. Solve the
  // lateral offset from the envelope of this body, independent of garment
  // choice. This keeps the bind joints and every clip stable when changing
  // outfits. The 9 mm reserve keeps the socket outside a wide rib cage.
  // Multiply both segments before solving their downward projection.
  // The extra fifth of reach preserves the upper-to-lower length ratio.
  const reach = 1 + 0.2 * longArms;
  const upper = (313 + 64 * (p.armLength - 0.5)) * reach;
  const lower = (254 + 52 * (p.armLength - 0.5)) * reach;
  const armX = Math.max(shoulder, chest + 9);
  const armRoot: V = [armX, y(600), -4];
  // A narrow trunk needs only ~5° of abduction. The elbow must clear the
  // waist by a muscle radius plus 22 mm of breathing space. The upper
  // arm passes the lower ribs around 60% of its length. Allow it to nestle
  // against the rib cage but keep the biceps outside its lateral surface.
  const rib = mix(waist, chest, 0.7);
  // Long arms or a short torso can lower the elbow past the waist.
  // Project the whole upper arm vertically to bound the lowest possible
  // elbow station. Follow the same 48–253 pelvic flare as the trunk and
  // blend in only additional clearance, preserving the neutral arm pose.
  const lowElbow = 600 - upper / rise;
  const flare = Math.max(0, hip - waist) * smooth(253, 48, lowElbow);
  const clearance = waist + Math.max(longArms, longNeck) * flare;
  const elbowX = Math.max(
    armX + 0.087 * upper,
    clearance + biceps + 22,
    // A broad pelvis under a narrow waist needs the turn to start at
    // the elbow. Keep the centre a quarter muscle radius beyond the hip.
    hip + 0.25 * biceps,
    armX + (rib + biceps + 4 - armX) / 0.6,
  );
  // Let the forearm gently turn out from the elbow. Large hips or thighs
  // need extra space for the palm, curled thumb and a trouser seam. Space
  // for the hand scales with the hand, even on an otherwise slender frame.
  // Reserve 22 mm for the outer seam and ease above the curled thumb.
  // On a long trunk the thumb can rest against the waist instead of
  // the thigh. Estimate the lowest possible wrist height relative to
  // the fork. From the thumb's base (~25 mm) to its tip (~90 mm), allow
  // up to 16 mm more space for a jacket hem and the flared iliac crest.
  const highHand = smooth(25, 90, armRoot[1] - upper - lower - crotch);
  const wristX = Math.max(
    elbowX + 0.059 * lower,
    Math.max(hip + 16 * highHand, 2 * thigh) + 35 * hand + 22,
  );
  // A slightly trailing elbow and forward wrist give about 18° of flexion.
  // Solve downward travel by Pythagoras so neither increased hip clearance
  // nor a wide waist accidentally lengthens either bone. Even opposing
  // endpoint pins keep lateral reach below the shorter bone length.
  const trail = 0.09 * upper,
    lead = 0.22 * lower;
  const elbow: V = [
    elbowX,
    armRoot[1] - Math.sqrt(upper ** 2 - (elbowX - armX) ** 2 - trail ** 2),
    armRoot[2] - trail,
  ];
  const wrist: V = [
    wristX,
    elbow[1] - Math.sqrt(lower ** 2 - (wristX - elbowX) ** 2 - lead ** 2),
    elbow[2] + lead,
  ];
  // The femur converges towards the knee. Moving both legs apart with
  // increasing thigh width keeps the medial faces from crossing the midline.
  // The joint is slightly outside the half-hip line. Extend the stance
  // when the thigh pin overfills the pelvis. Start the knee 71 mm from
  // the midline and bring it inwards by 5 mm on the wider pelvic frame.
  // A small 17 mm outward drift to each ankle avoids a rigid parallel pose.
  const hipJoint: V = [Math.max(hip * 0.54, thigh * 0.95), y(104), -12];
  const knee: V = [Math.max((71 - 5 * w) * girth, thigh * 0.84), 82 + (crotch - 82) * 0.525, 18];
  const ankle: V = [knee[0] + 17, 77 * foot, -6];
  const ball: V = [ankle[0] + 13 * foot, 27 * foot, ankle[2] + 120 * foot];
  return {
    p,
    legacyRig,
    studio: !legacyRig && usesStudio(p),
    point,
    y,
    chin,
    hip,
    waist,
    chest,
    neck,
    biceps,
    thigh,
    calf,
    hand,
    foot,
    armRoot,
    elbow,
    wrist,
    hipJoint,
    knee,
    ankle,
    ball,
  };
}
/** A frame belongs to one immutable recipe and may be shared by its draw callbacks. */
export type Frame = ReturnType<typeof frame>;

/** @param d - Recipe under construction. @param r - Rest frame.
 * Define parents before children. Positions are absolute metres here.
 * The mesh writer converts to parent-relative bind translations once. */
export function joints(d: Draft, r: Frame) {
  const { point, y, chin } = r;
  const hips = point([0, y(104), -12]);
  const chest = point([0, y(383), -15]);
  d.joint("hips", null, hips);
  d.joint("spine", "hips", point([0, y(212), -18]));
  // Share long torso arcs across the waist and rib cage. A split neck
  // keeps eye direction decoupled from the lower cervical attachment.
  if (!r.legacyRig) d.joint("lumbar", "spine", point([0, y(299), -17]));
  d.joint("chest", r.legacyRig ? "spine" : "lumbar", chest);
  d.joint("neck", "chest", point([0, y(665), -25]));
  if (!r.legacyRig) d.joint("cervical", "neck", point([0, chin, -21]));
  d.joint("head", r.legacyRig ? "neck" : "cervical", point([0, chin + 59, -16]));
  d.group("body", "Body", null, hips);
  d.group("torso", "Torso", "body", chest);
  for (const s of [1, -1] as const) {
    const id = prefix(s);
    d.joint(id + "Shoulder", "chest", point([r.neck * 0.67, y(598), -3], s));
    d.joint(id + "UpperArm", id + "Shoulder", point(r.armRoot, s));
    d.joint(id + "Forearm", id + "UpperArm", point(r.elbow, s));
    d.joint(id + "Hand", id + "Forearm", point(r.wrist, s));
    d.joint(id + "Thigh", "hips", point(r.hipJoint, s));
    d.joint(id + "Shin", id + "Thigh", point(r.knee, s));
    d.joint(id + "Foot", id + "Shin", point(r.ankle, s));
    d.joint(id + "Toes", id + "Foot", point(r.ball, s));
    if (r.legacyRig) continue;
    // Side branches on the segment axes rotate skin without rotating
    // the next pivot. Inserting a roll into the chain instead would feed
    // pronation back into the elbow pole and move a previously locked grip.
    for (const [bone, start, end] of [
      ["UpperArm", r.armRoot, r.elbow],
      ["Forearm", r.elbow, r.wrist],
      ["Thigh", r.hipJoint, r.knee],
      ["Shin", r.knee, r.ankle],
    ] as const)
      d.joint(id + bone + "Roll", id + bone, point(along(start, end, 0.5), s));
  }
}

/** The trunk has six angular panels. Each arm shares the four sides of an
 * opening one panel wide. A leg uses three panels of the pelvis and adds
 * the fourth along the central saddle. These relationships hold at every LOD.
 * @param lod - Requested detail. @returns Cells along one panel. */
export const panel = (lod: Level) => ([8, 6, 4] as const)[lod];

/** @param m - Current material stream. @param sides - Samples per closed ring.
 * @param rows - Ordered station parameters. @param sample - Vertex callback
 * receiving angle in turns and one station. @param flip - Reverse orientation.
 * Connect adjacent rings without allocating intermediate geometry. The
 * default order is increasing azimuth crossed with increasing elevation. */
export function loft<T>(
  m: Mesh,
  sides: number,
  rows: readonly T[],
  sample: (u: number, t: T) => number,
  flip = false,
) {
  let previous: number[] = [];
  for (const row of rows) {
    const next = Array.from({ length: sides }, (_, i) => sample(i / sides, row));
    if (previous.length) {
      for (let i = 0; i < sides; i++) {
        const j = (i + 1) % sides;
        const a = previous[i],
          b = previous[j],
          c = next[j],
          d = next[i];
        if (a === undefined || b === undefined || c === undefined || d === undefined)
          throw Error("Incomplete human section");
        if (flip) m.quad(a, d, c, b);
        else m.quad(a, b, c, d);
      }
    }
    previous = next;
  }
}

/** @param m - Current draw. @param n - Ring size. @param centre - Pole index.
 * @param sample - Boundary index at a fraction of one turn.
 * @param reverse - Invert for the other end or a mirrored limb.
 * A triangle fan reaches a single point without collapsed quads. */
export function cap(
  m: Mesh,
  n: number,
  centre: number,
  sample: (u: number) => number,
  reverse: boolean,
) {
  const start = sample(0);
  let a = start;
  for (let i = 1; i <= n; i++) {
    const b = i === n ? start : sample(i / n);
    if (reverse) m.tri(centre, b, a);
    else m.tri(centre, a, b);
    a = b;
  }
}

/** Distribute roll around the segment centre, fading at both bends.
 * @param skin - Weights along one limb, including its joint transitions.
 * @param bone - Main member owning the helper.
 * @param t - Fractional travel on this member.
 * @returns The same weight sum on a maximum of three influences. The
 * plateau spans the muscle belly. Both endpoints remain rigid to avoid opening a seam. */
export function rollSkin(skin: Skin, bone: string, t: number): Skin {
  const fraction = smooth(0.08, 0.57, t) * smooth(1, 0.77, t);
  if (!fraction) return skin;
  const base: Exclude<Skin, string> = typeof skin === "string" ? [[skin, 1]] : skin;
  return base.flatMap(([id, w]): [string, number][] =>
    id !== bone
      ? [[id, w]]
      : [
          [id, w * (1 - fraction)],
          [id + "Roll", w * fraction],
        ],
  );
}
