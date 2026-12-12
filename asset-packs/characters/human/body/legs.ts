import type { Draft, Mesh, Skin, V } from "../mesh";
import {
  along,
  bell,
  loft,
  mix,
  pair,
  panel,
  prefix,
  smooth,
  type Frame,
  type Level,
  type Side,
} from "./frame";
import { fork, hipSkin, legEase } from "./trunk";
import { bottomCut } from "./parameters";

/** @param r - Shape. @returns Distal station at the top of the shoe.
 * The ankle pivot stays in place beneath the boot shaft. Reserves are
 * fractions of the shin from 1% for a low oxford opening through 4%
 * for trainers and 13% for a high collar to 24% for a full boot shaft. */
export const shoeLine = (r: Frame) =>
  ({ none: 2, oxfords: 1.99, sneakers: 1.96, highTops: 1.87, boots: 1.76 })[r.p.shoes];

/** @param r - Rest shape. @param s - Side.
 * @param u - Turn from front through the outer edge of the leg.
 * @param t - 0 at fork, 1 at knee, 2 at ankle.
 * @param ease - Added cloth allowance in reference mm.
 * @returns One point and up to three joint influences. The central saddle
 * is shared, while ankle and knee centres follow the underlying bones. */
export function legSection(
  r: Frame,
  s: Side,
  u: number,
  t: number,
  ease: number,
): readonly [V, Skin] {
  const seamAngle = Math.min(1, (((u + 0.125) % 1) * 4) / 3);
  if (t === 0) return [fork(r, s, u), hipSkin(s, seamAngle, 0)];
  const id = prefix(s);
  const { thigh, calf, ankle, knee, p } = r;
  const a = u * 2 * Math.PI,
    sn = Math.sin(a),
    cs = Math.cos(a);
  // The medial thigh starts just off centre. Ease on loose garments goes
  // predominantly outwards at the inseam rather than intersecting its pair.
  const top: V = [Math.max(thigh, r.hip * 0.53), r.y(0), -3];
  const at = t <= 1 ? along(top, knee, t) : along(knee, ankle, t - 1);
  const kneecap = 44 + 0.105 * thigh;
  const shin = 32 * r.foot + 4 * p.fat;
  // Outer quadriceps peak above the teardrop on the inner side. The calf
  // has a high lateral and lower medial head, with a narrow Achilles below.
  const outer = bell((t - 0.33) / 0.26),
    inner = bell((t - 0.78) / 0.14);
  const bulge = bell((t - (1.32 - 0.045 * sn)) / 0.235);
  const peak = calf - (kneecap + shin) * 0.5;
  const width =
    t <= 1
      ? mix(thigh, kneecap, smooth(0.16, 0.95, t)) +
        p.muscle * (5 * sn * outer - 7 * sn * inner) -
        2 * bell((t - 0.89) / 0.05)
      : mix(kneecap, shin, smooth(1, 1.77, t)) + peak * bulge + 3 * bell((t - 1.93) / 0.056);
  const depth = t <= 1 ? width * (1.08 + 0.045 * outer) + 4 * inner : width + 5 * bulge;
  const fold =
    ease *
    p.fit *
    (Math.sin(55 * t + 3 * sn) * bell((t - 1.06) / 0.16) +
      Math.sin(52 * t + 2 * cs) * bell((t - 1.78) / 0.155)) *
    0.26;
  const cuff = ease * (1 + 0.36 * smooth(1.39, 1.87, t)) + fold;
  const dx = (width + cuff) * sn;
  const x = Math.max(1.8 + t * 7, at[0] + dx);
  // Bow the shin gently away from the kneecap, and build most calf
  // fullness behind the tibia. Shift the row down near the fork so even
  // the lowest midpoint of the saddle has positive separation.
  const y = at[1] + 3 * sn * bell((t - 0.87) / 0.15);
  const z = at[2] + (depth + cuff) * cs + 4 * outer - 15 * bulge + 7 * bell((t - 1) / 0.088) * cs;
  const joint =
    t < 0.55
      ? hipSkin(s, seamAngle, at[1] - top[1])
      : t < 1.5
        ? pair(id + "Thigh", id + "Shin", smooth(0.86, 1.14, t))
        : pair(id + "Shin", id + "Foot", smooth(1.84, 2.12, t));
  const regular = r.point([x, y, z], s);
  if (t >= 0.36) return [regular, joint];
  // Blend each meridian away from the actual pelvis boundary. This keeps
  // the silhouette tangent through the trochanter and the centre seam
  // continuous for wide hips with slender thighs or the reverse.
  const seam = fork(r, s, u);
  const v = smooth(0, 0.32, t);
  const dy = seam[1] - r.point([0, r.y(0), 0])[1];
  const blend = along(seam, regular, v);
  return [[blend[0], regular[1] + dy * (1 - v), blend[2]], joint];
}

/** @param d - Construction inventory. @param r - Frame. @param s - Side.
 * Split the axial chart only where its owner changes. Skin hidden inside
 * the trouser tube is omitted and the matching terminal section folds in. */
export function legs(d: Draft, r: Frame, s: Side) {
  const id = prefix(s),
    { p } = r;
  const end = shoeLine(r);
  const cut = bottomCut(p);
  const long = cut === "long";
  const hem = { none: 0, briefs: 0.14, shorts: 0.72, long: end }[cut];
  const ease = legEase(r);
  const width = long ? 0.055 : 0.034;
  /** @param m - Stream. @param l - Detail. @param start - First station.
   * @param stop - Last station. @param add - Fabric allowance.
   * Clip to the requested interval while retaining its exact boundaries. */
  function span(m: Mesh, l: Level, start: number, stop: number, add: number) {
    const ts =
      l === 0
        ? [
            0.067, 0.12, 0.195, 0.267, 0.34, 0.43, 0.52, 0.61, 0.7, 0.79, 0.86, 0.925, 0.975, 1,
            1.055, 1.11, 1.17, 1.24, 1.32, 1.41, 1.51, 1.61, 1.69, 1.76, 1.82, 1.88, 1.925, 1.96,
          ]
        : l === 1
          ? [0.085, 0.19, 0.34, 0.5, 0.63, 0.78, 0.89, 1, 1.095, 1.21, 1.34, 1.51, 1.66, 1.79, 1.92]
          : [0.11, 0.29, 0.55, 0.8, 1, 1.15, 1.35, 1.58, 1.79];
    // Keep 1 mm between stations when a hem nearly matches an interior row.
    const rows = [start, ...ts.filter((t) => t > start + 0.004 && t < stop - 0.004), stop];
    loft(m, 4 * panel(l), rows, (u, t) => m.weld(...legSection(r, s, u, t, add)), s === 1);
  }
  if (hem > 0) {
    const leg = id + "TrouserLeg";
    d.part(leg, "TrouserLeg", "bottom", r.point(r.hipJoint, s), "pants", 2, (m, l) => {
      span(m, l, 0, hem - width, ease);
    });
    const edge = legSection(r, s, 0, hem, 0)[0];
    d.part(leg + ".hem", "Hem", leg, edge, "pantsTrim", 2, (m, l) => {
      const rows: readonly (readonly [number, number])[] = [
        [hem - width, ease],
        [hem - width + 0.007, ease + 1.5],
        [hem - 0.006, ease + 1.5],
        [hem, 0],
      ];
      loft(m, 4 * panel(l), rows, (u, [t, add]) => m.weld(...legSection(r, s, u, t, add)), s === 1);
    });
    if (p.bottom !== "briefs") pocket(d, r, s, leg, ease);
  }
  if (!long) {
    d.part(id + "Thigh", "Thigh", "body", r.point(r.hipJoint, s), "skin", 2, (m, l) => {
      span(m, l, hem, 1, 0);
    });
    d.part(id + "Shin", "Shin", id + "Thigh", r.point(r.knee, s), "skin", 2, (m, l) => {
      span(m, l, 1, end, 0);
    });
  }
}

/** @param d - Inventory. @param r - Rest frame. @param s - Side.
 * @param leg - Ownership key. @param ease - Cloth allowance.
 * A slanted welt lies on the outer thigh. Lift its bound edge a few mm
 * to account for chordal approximation on the curved fabric. */
function pocket(d: Draft, r: Frame, s: Side, leg: string, ease: number) {
  const alongSeam = (u: number, v: number) =>
    legSection(r, s, 0.115 + 0.096 * v + 0.013 * u, 0.116 + 0.21 * v, ease + 5);
  d.part(leg + ".pocket", "Pocket", leg, alongSeam(0.5, 0.5)[0], "pantsTrim", 1, (m, l) => {
    m.grid(1, panel(l), (u, v) => m.vertex(...alongSeam(u, v)), false, s === 1);
  });
}
