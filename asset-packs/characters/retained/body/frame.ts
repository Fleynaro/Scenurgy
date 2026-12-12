import { headHeight, type Human } from "../parameters";
import type { Draft, Mesh, Skin, V } from "../../human/mesh";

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
 * @returns Job-local landmarks with a single conversion to asset metres. */
export function frame(p: Human) {
  const { fat: f, muscle: m, femininity: w } = p;
  const scale = p.height / 1760;
  /** @param xyz - Reference mm, X positive away from the trunk.
   * @param s - Side, or +1 for an axial point. @returns Asset-space metres. */
  const point = ([x, y, z]: V, s: Side = 1): V => [s * x * scale, y * scale, z * scale];
  // 100 mm of inseam travel changes the remaining trunk length by the
  // opposite amount. Keep the base of the neck 52 mm below the chin.
  const chin = 1760 - headHeight(p) / scale;
  const crotch = 805 + 100 * (p.legLength - 0.5);
  const rise = (chin - 52 - crotch) / 680;
  /** @param t - Trunk station, from the fork (0) to neck (680).
   * @returns Vertical coordinate in reference millimetres. */
  const y = (t: number) => crotch + t * rise;
  // Half widths. Soft tissue mostly adds waist and hip volume. Development
  // broadens the rib cage and shoulder girdle appreciably more than the waist.
  const hip = 148 + 16 * w + 48 * f + 14 * m + 38 * (p.hipWidth - 0.5);
  const waist = 123 - 16 * w + 80 * f + 14 * m + 42 * (p.waistWidth - 0.5);
  const chest =
    151 - 19 * w + 39 * f + 30 * m + 21 * (p.chestSize - 0.5) + 24 * (p.shoulderWidth - 0.5);
  const neck = 46 - 6 * w + 12 * m + 10 * f;
  const shoulder = 179 - 22 * w + 37 * f + 24 * m + 48 * (p.shoulderWidth - 0.5);
  // Limb girths are radii. Additional size controls affect bulk more
  // strongly around the muscle belly than at the bony ends.
  const biceps = 37 - 4 * w + 24 * m + 21 * f + 16 * (p.armSize - 0.5);
  const thigh = 68 + 5 * w + 20 * m + 29 * f + 20 * (p.thighSize - 0.5);
  const calf = 47 - 2 * w + 15 * m + 12 * f + 17 * (p.calfSize - 0.5);
  const hand = 1 - 0.085 * w + 0.24 * (p.handSize - 0.5);
  const foot = 1 - 0.08 * w + 0.24 * (p.footSize - 0.5);
  const upper = 310 + 65 * (p.armLength - 0.5);
  const lower = 258 + 54 * (p.armLength - 0.5);
  // Slightly flexed arms allow the fingers to clear the hips. The unit
  // direction at the upper arm has a 16 degree lateral component and the
  // forearm adds 11 degrees of forward flexion. Wider builds open the axilla.
  const armX = Math.max(shoulder, chest + 19);
  const armRoot: V = [armX, y(600), -6];
  const elbow: V = [armX + 0.276 * upper + 23 * f, armRoot[1] - 0.958 * upper, -21];
  const wrist: V = [elbow[0] + 0.225 * lower, elbow[1] - 0.955 * lower, elbow[2] + 0.19 * lower];
  // The femur converges towards the knee. Moving both legs apart with
  // increasing thigh width keeps the medial faces from crossing the midline.
  const hipJoint: V = [Math.max(hip * 0.53, thigh * 0.93), y(104), -12];
  const knee: V = [Math.max(87, thigh * 0.9) + 6 * w, 82 + (crotch - 82) * 0.525, 22];
  const ankle: V = [knee[0] + 23, 77 * foot, -6];
  const ball: V = [ankle[0] + 13 * foot, 27 * foot, ankle[2] + 120 * foot];
  return {
    p,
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
  d.joint("chest", "spine", chest);
  d.joint("neck", "chest", point([0, y(665), -25]));
  d.joint("head", "neck", point([0, chin + 59, -16]));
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
