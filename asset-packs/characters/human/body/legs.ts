import { measured } from "../base/registration";
import { defaults } from "../parameters";
import type { Draft, Mesh, Skin, V } from "../mesh";
import {
  along,
  bell,
  loft,
  mix,
  pair,
  panel,
  rollSkin,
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
  // Shape the bony ends separately. The knee gains only one tenth of
  // additional thigh girth, with a 3 mm reduction for the narrower joint
  // frame. Ankle width tracks foot scale and gets only 3 mm of padding.
  const kneecap = 40 - 3 * p.femininity + thigh * 0.1 + 5 * p.fat;
  const ankleRadius = 28 * r.foot + 3 * p.fat;
  // Anchor each muscle to a different side of the leg. The outer quad
  // peaks one third down the thigh. The teardrop on the inner side sits
  // just above the knee. Blend both to *zero* at the joint so switching
  // from thigh to shin never introduces a jump in radius.
  const outer = bell((t - 0.33) / 0.26);
  const inner = bell((t - 0.78) / 0.14);
  const quad = smooth(1, 0.82, t);
  const relief = (1 - 0.62 * p.fat) / (1 + ease / 7);
  const muscle = p.muscle * relief;
  const femur =
    mix(thigh, kneecap, smooth(0.14, 0.97, t)) +
    quad * muscle * (4 * Math.max(sn, 0) * outer + 6 * Math.max(-sn, 0) * inner);
  // The two calf heads peak 8% of a shin length apart. The calf pin
  // describes the peak itself. Interpolating through this value avoids
  // adding the muscle a second time to a wide knee or a wide ankle.
  const peak = 1.32 - 0.04 * sn;
  const bulge = bell((t - peak) / 0.245);
  const shin = mix(mix(kneecap, calf, smooth(1.06, peak, t)), ankleRadius, smooth(peak, 1.84, t));
  // Offset the ankle bones vertically. A shallow narrowing below the
  // knee keeps the projection of the kneecap distinct in front view.
  const ankleBone = 3.5 * bell((t - (1.93 + 0.026 * sn)) / 0.06);
  const notch = 2.6 * bell((t - 1.085) / 0.082);
  // The source stance is wider. Keep the target hip and knee axes,
  // transferring the contour around them. Feather the sample through
  // the explicit pelvic saddle and the ankle/sock transition.
  const w = p.femininity;
  const crossRadius = (u: number) =>
    0.5 * (measured("leg", w, u, 20 * t) + measured("leg", w, u + 16, 20 * t));
  const side = r.studio ? crossRadius(8) : 0;
  const taper = smooth(1.91, 1.67, t);
  const ridge = r.studio
    ? (measured("leg", w, u * 32, t * 20) - side) * smooth(0.08, 0.37, t) * taper * 0.68 * relief
    : 0;
  const analytic = (t <= 1 ? femur : shin) + relief * (ankleBone - notch) + ridge;
  // The original calf retains volume lower down than the legacy analytic
  // taper. Transfer the measured transverse and sagittal *diameters*, not
  // just their directional relief. Subtract the neutral analytic diameter
  // so the independent calf pin, body mass, muscle and boot cut still work.
  // Fade before the joint and cuff, where other authored pieces mate.
  const fit = r.studio ? smooth(1.06, 1.26, t) * smooth(1.88, 1.7, t) : 0;
  let width = analytic;
  let depth = analytic * (1 + quad * (0.08 + 0.045 * outer)) + quad * 4 * inner;
  if (fit) {
    const neutralCalf = 45 - 2 * w + 12 * defaults.muscle + 10 * defaults.fat;
    const neutralThigh = 67 + 6 * w + 17 * defaults.muscle + 25 * defaults.fat;
    const neutralKnee = 40 - 3 * w + 0.1 * neutralThigh + 5 * defaults.fat;
    const neutralAnkle = 28 * (1 - 0.08 * w) + 3 * defaults.fat;
    const neutralShin = mix(
      mix(neutralKnee, neutralCalf, smooth(1.06, peak, t)),
      neutralAnkle,
      smooth(peak, 1.84, t),
    );
    width += fit * (side - neutralShin);
    // Existing Studio relief already uses the difference to the transverse
    // radius. Correct the neutral depth for that contribution once.
    const fore = crossRadius(0);
    depth +=
      fit *
      (fore - neutralShin - 6 * bulge - (fore - side) * 0.68 * (1 - 0.62 * defaults.fat) * taper);
  }
  // Fabric prevents the lower leg from following the Achilles too
  // closely. Pressed slacks hang from the thigh and bridge more of the
  // knee hollow. Denim tracks the lower leg, with a shorter taper and
  // sharper folds at the knee. Match the bare ankle exactly at ease=0.
  const pressed = p.bottom === "slacks";
  const denim = p.bottom === "jeans";
  const ankleFullness = pressed ? 1.55 : denim ? 0.21 : 0.78;
  const drape =
    ease *
    (1 +
      ankleFullness * smooth(1.29, 1.83, t) +
      (pressed ? 0.85 : denim ? 0.11 : 0.37) * bell((t - 1.01) / 0.24));
  // Two diagonal waves, with ~45 mm pitch at reference height. Fade out
  // around the calf and above the thigh to preserve the crotch transition.
  const fold =
    ease *
    (0.35 + 0.65 * p.fit) *
    (pressed ? 0.11 : denim ? 0.34 : 0.24) *
    (Math.sin(55 * t + 3 * sn) * bell((t - 1.06) / 0.16) +
      Math.sin(52 * t + 2 * cs) * bell((t - 1.78) / 0.155));
  const cloth = drape + fold;
  // Maintain a small gap at the inseam. Compress the inner arc affinely
  // instead of clamping several meridians to a vertical plane. The outer
  // edge stays fixed while the inside moves out by the full shortfall.
  const clearance = Math.max(0, 1.8 + t * 7 + width + cloth - at[0]);
  const x = at[0] + (width + cloth) * sn + clearance * 0.5 * (1 - sn);
  const y = at[1] + 3 * sn * bell((t - 0.87) / 0.15);
  // Keep the tibial crest comparatively straight by distributing most
  // calf mass posteriorly. Patella relief belongs on the front alone.
  // A pressed leg gets a 5 mm centre ridge on the existing meridians.
  const patella = (5 + 6 * relief) * bell((t - 0.99) / 0.092) * Math.max(cs, 0) ** 4;
  const crease = pressed ? Math.min(5, ease) * smooth(0.16, 0.45, t) * bell(sn / 0.15) : 0;
  const z = at[2] + (depth + cloth + 6 * bulge + crease) * cs + 4 * outer - 13 * bulge + patella;
  const joint =
    t < 0.55
      ? hipSkin(s, seamAngle, at[1] - top[1])
      : t < 1.5
        ? pair(id + "Thigh", id + "Shin", smooth(0.86, 1.14, t))
        : pair(id + "Shin", id + "Foot", smooth(1.84, 2.12, t));
  const regular = r.point([x, y, z], s);
  if (t >= 0.36)
    return [regular, r.legacyRig ? joint : rollSkin(joint, id + (t < 1 ? "Thigh" : "Shin"), t % 1)];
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
  // A narrow denim turn-up and a short pressed edge use less vertical
  // fabric than a knit cuff. Shorts keep their 3.4% thigh-height band.
  const width = long
    ? p.bottom === "slacks"
      ? 0.028
      : p.bottom === "jeans"
        ? 0.041
        : 0.055
    : 0.034;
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
  // Denim uses a curved pocket opening. A vertical welt on pressed
  // slacks keeps clear of the centre crease. The signed parameter u
  // spans 1.3% of a turn, about 7 mm on an 85 mm thigh radius.
  const alongSeam = (u: number, v: number) => {
    const turn =
      r.p.bottom === "jeans"
        ? 0.066 + 0.145 * v
        : r.p.bottom === "slacks"
          ? 0.157 + 0.061 * v
          : 0.115 + 0.096 * v;
    const t = r.p.bottom === "jeans" ? 0.12 + 0.12 * Math.sin((v * Math.PI) / 2) : 0.116 + 0.21 * v;
    return legSection(r, s, turn + 0.013 * u, t, ease + 5);
  };
  d.part(leg + ".pocket", "Pocket", leg, alongSeam(0.5, 0.5)[0], "pantsTrim", 1, (m, l) => {
    m.grid(1, panel(l), (u, v) => m.vertex(...alongSeam(u, v)), false, s === 1);
  });
}
