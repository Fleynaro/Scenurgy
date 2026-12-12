import type { Draft, Mesh, Skin, V } from "../mesh";
import {
  along,
  bell,
  cap,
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
import { armhole } from "./trunk";

/** @param r - Rest frame. @param s - Side. @param u - Circumference fraction.
 * @param t - Normalized length, 0 at the shoulder, 1 at the elbow and 2 at
 * the wrist. @param ease - Clothing allowance in mm.
 * @returns Bind position and weights. A mildly inclined section puts the
 * elbow crease in front and carries the wrist plane into the palm. */
function section(r: Frame, s: Side, u: number, t: number, ease: number): readonly [V, Skin] {
  const { p, biceps: b } = r;
  const a = u * 2 * Math.PI,
    sn = Math.sin(a),
    cs = Math.cos(a);
  const id = prefix(s);
  const at = t <= 1 ? along(r.armRoot, r.elbow, t) : along(r.elbow, r.wrist, t - 1);
  // Girth follows the two muscle bellies independently. Preserve a bony
  // elbow and a flattened wrist with the broad axis running front to back.
  const elbow = 32 + 0.21 * b;
  const belly = bell((t - 0.65) / 0.235);
  const wrist = 19 * r.hand + 3 * p.fat;
  const size =
    t <= 1 ? mix(b, elbow, smooth(0.68, 1, t)) : mix(elbow, wrist, smooth(1.25, 1.93, t));
  const flex = t <= 1 ? belly * p.muscle * (cs > 0 ? 9 : 5) : bell((t - 1.23) / 0.22) * (b * 0.23);
  const crease = t < 1.04 ? bell((t - 0.98) / 0.075) : 0;
  const wrinkle = ease * p.fit * Math.sin(t * 44 + sn * 2) * bell((t - 1.17) / 0.24) * 0.15;
  const width = size + ease + wrinkle + flex * 0.56;
  const depth = size + ease + wrinkle + flex + 8 * smooth(1.43, 1.92, t) - crease * cs * 5;
  const pos: V = [
    at[0] + width * sn,
    at[1] + width * sn * 0.245 + depth * cs * 0.16 * smooth(0.85, 1.36, t),
    at[2] + depth * cs,
  ];
  const skin =
    t < 1.5
      ? pair(id + "UpperArm", id + "Forearm", smooth(0.81, 1.17, t))
      : pair(id + "Forearm", id + "Hand", smooth(1.86, 2.14, t));
  return [r.point(pos, s), skin];
}

/** @param r - Rest frame. @param s - Side. @param u - Circumference fraction.
 * @param index - Deltoid station. @param ease - Sleeve thickness in mm.
 * @returns An axillary ring. A shoulder turns the section plane through
 * nearly 90 degrees. Its upper edge travels out over the deltoid while the
 * lower edge descends just a few millimetres into the inside of the arm. */
function shoulder(r: Frame, s: Side, u: number, index: number, ease: number): readonly [V, Skin] {
  if (index === 0) return armhole(r, s, u);
  const { armRoot, elbow, biceps: b } = r;
  const id = prefix(s);
  const a = u * 2 * Math.PI,
    sn = Math.sin(a),
    cs = Math.cos(a);
  const radius = b + ease;
  // Lateral and medial edges meet the ordinary upper-arm sweep at t=0.6.
  // The small relief of the last two outer rows defines the deltoid notch.
  const end = along(armRoot, elbow, 0.6);
  const armpit = r.chest + ease;
  const high = r.y(644) + ease * 0.24;
  const low = r.y(480);
  const x = armRoot[0];
  // [outer X, inner X, outer Y, inner Y, depth, upper-arm influence].
  const stations: readonly (readonly [number, number, number, number, number, number])[] = [
    [x - 0.31 * b, armpit + 2, high, low - 5, 1.05 * radius, 0.18],
    [x + 0.21 * radius, armpit + 5, high - 6, low - 10, 1.15 * radius, 0.36],
    [x + 0.76 * radius, armpit + 9, high - 25, low - 15, 1.19 * radius, 0.61],
    [x + 1.14 * radius, armpit + 13, high - 58, low - 22, 1.16 * radius, 0.84],
    [
      end[0] + 0.84 * radius,
      end[0] - 1.12 * radius,
      mix(high, end[1], 0.61),
      mix(low, end[1] - radius * 0.25, 0.56),
      1.05 * radius,
      1,
    ],
    [
      end[0] + 0.94 * radius,
      end[0] - 1.08 * radius,
      mix(high, end[1], 0.79),
      mix(low, end[1] - radius * 0.25, 0.8),
      radius,
      1,
    ],
  ];
  const row = stations[index - 1];
  if (!row) throw Error("Missing shoulder station");
  const [ox, ix, oy, iy, depth, bend] = row;
  const v = (sn + 1) / 2;
  const pos: V = [mix(ix, ox, v), mix(iy, oy, v), mix(-9, end[2], bend) + depth * cs];
  // Let the first two rings follow the cut before sweeping into the
  // deltoid, especially at the flatter edge of a sleeveless shirt.
  const q = r.point(pos, s);
  const at = index < 3 ? along(armhole(r, s, u)[0], q, index === 1 ? 0.38 : 0.76) : q;
  // Keep the very top of the shoulder on the clavicle during abduction.
  // Below the apex, blend progressively into the moving upper arm.
  const load = bend * (1 - 0.78 * Math.max(0, sn) * smooth(5, 2, index));
  if (index < 3) {
    const source = armhole(r, s, u)[1];
    const bone = id + "UpperArm";
    if (typeof source === "string") return [at, pair(source, bone, load)];
    return [at, [...source.map(([key, w]) => [key, w * (1 - load)] as const), [bone, load]]];
  }
  return [at, pair(id + "Shoulder", id + "UpperArm", load)];
}

/** @param d - Semantic inventory. @param r - Rest frame. @param s - Side.
 * The sleeve endpoint is a change of material on the same articulated
 * surface. It has a finished cuff, including a short inward return. */
export function arms(d: Draft, r: Frame, s: Side) {
  const id = prefix(s),
    { p } = r;
  const sleeve = p.top !== "none" && p.top !== "tank",
    short = p.top === "tee";
  const ease = sleeve ? 6 + 12 * p.fit + (short ? 0 : 5) : 0;
  const upper = id + (sleeve ? "Sleeve" : "UpperArm");
  d.part(
    upper,
    sleeve ? "Sleeve" : "UpperArm",
    sleeve ? "top" : "torso",
    r.point(r.armRoot, s),
    sleeve ? "shirt" : "skin",
    2,
    (m, l) => {
      const steps = l === 0 ? [0, 1, 2, 3, 4, 5, 6] : l === 1 ? [0, 1, 3, 4, 5, 6] : [0, 2, 4, 6];
      const rows = short ? [0.6] : l === 2 ? [0.6, 0.82, 1] : [0.6, 0.69, 0.78, 0.87, 0.94, 1];
      loft(
        m,
        4 * panel(l),
        [...steps.map((i) => -i), ...rows],
        (u, t) => m.weld(...(t <= 0 ? shoulder(r, s, u, -t, ease) : section(r, s, u, t, ease))),
        s === 1,
      );
    },
  );
  if (short) {
    d.part(
      id + "UpperArm",
      "UpperArm",
      "torso",
      r.point(along(r.armRoot, r.elbow, 0.77), s),
      "skin",
      2,
      (m, l) => {
        loft(
          m,
          4 * panel(l),
          l === 2 ? [0.67, 0.84, 1] : [0.67, 0.75, 0.84, 0.93, 1],
          (u, t) => m.weld(...section(r, s, u, t, 0)),
          s === 1,
        );
      },
    );
  }
  const full = sleeve && !short;
  d.part(
    id + (full ? "LowerSleeve" : "Forearm"),
    full ? "Sleeve" : "Forearm",
    full ? upper : id + "UpperArm",
    r.point(r.elbow, s),
    full ? "shirt" : "skin",
    2,
    (m, l) => {
      const rows =
        l === 0
          ? [1, 1.05, 1.11, 1.18, 1.26, 1.35, 1.44, 1.53, 1.65, 1.76]
          : l === 1
            ? [1, 1.11, 1.23, 1.36, 1.55, 1.74]
            : [1, 1.23, 1.47, 1.71];
      loft(
        m,
        4 * panel(l),
        [...rows, ...(full ? [1.84] : [1.88, 2])],
        (u, t) => m.weld(...section(r, s, u, t, full ? ease : 0)),
        s === 1,
      );
    },
  );
  if (sleeve) {
    const start = short ? 0.6 : 1.84,
      stop = short ? 0.67 : 2;
    const cuff = short ? ease + 1 : 5;
    const centre = short ? along(r.armRoot, r.elbow, 0.635) : along(r.elbow, r.wrist, 0.92);
    d.part(id + "Cuff", "Cuff", upper, r.point(centre, s), "shirtTrim", 2, (m, l) => {
      const rows: readonly (readonly [number, number])[] = [
        [start, ease],
        [start + 0.015, cuff],
        [stop - 0.012, cuff],
        [stop, 0],
      ];
      loft(m, 4 * panel(l), rows, (u, [t, e]) => m.weld(...section(r, s, u, t, e)), s === 1);
    });
  }
  hand(d, r, s);
}

/** @param d - Inventory. @param r - Frame. @param s - Side.
 * Flatten the palm against the leg and spread the metacarpals along +Z.
 * The wrist shares its exact section and weights with either sleeve or skin. */
function hand(d: Draft, r: Frame, s: Side) {
  const id = prefix(s) + "Hand";
  const { wrist, point, hand: h } = r;
  /** @param x - Lateral mm. @param y - Distance down from wrist. @param z - Forward mm.
   * @returns A point in asset metres in the hand's slightly inclined frame. */
  const local = (x: number, y: number, z: number) =>
    point(
      [
        wrist[0] + h * (x + 0.105 * y),
        wrist[1] + h * (-y + 0.09 * x + 0.12 * z),
        wrist[2] + h * (z + 0.105 * y),
      ],
      s,
    );
  d.part(id, "Hand", "body", point(wrist, s), "skin", 2, (m, l) => {
    // Each row gives distance from the wrist, thickness, breadth and forward
    // bias. The palm closes inside the four finger roots.
    const rows: readonly (readonly [number, number, number, number])[] = [
      [0, 0, 0, 0],
      [14, 19, 33, 3],
      [34, 21, 38, 4],
      [53, 20, 41, 2],
      [71, 17, 42, 0],
      [86, 15, 40, 1],
      [95, 10, 35, 3],
    ];
    const n = 4 * panel(l);
    const sample = (u: number, [y, x, z, f]: readonly [number, number, number, number]) => {
      if (y === 0) return m.weld(...section(r, s, u, 2, 0));
      const a = u * 2 * Math.PI;
      const px = Math.sin(a) * (1 + 0.22 * Math.cos(a) ** 2);
      return m.weld(
        local(x * px, y, z * Math.cos(a) + f),
        pair(prefix(s) + "Forearm", id, smooth(-30, 30, y)),
      );
    };
    loft(m, n, l === 2 ? rows.filter((_, i) => i % 2 === 0) : rows, sample, s === 1);
    cap(m, n, m.vertex(local(0, 98, 3), id), (u) => sample(u, [95, 10, 35, 3]), s === 1);
  });
  // Name, forward offset, knuckle distance, articulated length and radius
  // in the reference palm. The thumb starts closer to the wrist.
  const digits = [
    ["Thumb", 28, 35, 67, 12],
    ["Index", 29, 84, 75, 10],
    ["Middle", 9, 87, 84, 10],
    ["Ring", -11, 86, 78, 9.5],
    ["Little", -29, 81, 63, 8.5],
  ] as const;
  for (const [name, z, start, length, radius] of digits) {
    const key = prefix(s) + name,
      thumb = name === "Thumb";
    /** @param t - Digit fraction. @param x - Local width. @param depth - Local depth.
     * @returns Position on a curling finger. The thumb opposes the fingers
     * and opens anteriorly. The other tips turn slightly towards the palm. */
    const at = (t: number, x = 0, depth = 0): V =>
      local(
        x - (thumb ? 9 + 16 * t : 22 * t * t),
        start + t * length,
        z + depth + (thumb ? 36 * t - 9 * t * t : z * 0.22 * t),
      );
    // Proximal, intermediate and terminal phalanges have independent pivots.
    d.joint(key + "1", id, at(0));
    d.joint(key + "2", key + "1", at(0.44));
    d.joint(key + "3", key + "2", at(0.74));
    d.part(key, thumb ? "Thumb" : "Finger", id, at(0), "skin", 2, (m, l) => {
      digit(m, l, s, key, id, at, radius);
    });
  }
}

/** @param m - Stream. @param l - Detail. @param s - Reflection.
 * @param key - Digit joint prefix. @param palm - Wrist joint.
 * @param at - Local-to-asset map. @param radius - Root radius in mm.
 * Blend on the two sides of each knuckle. Keep separate silhouettes even
 * at a distance, with progressively fewer sections and meridians. */
function digit(
  m: Mesh,
  l: Level,
  s: Side,
  key: string,
  palm: string,
  at: (t: number, x: number, z: number) => V,
  radius: number,
) {
  const n = panel(l) + 2;
  const sample = (u: number, t: number) => {
    const a = u * 2 * Math.PI;
    const joint =
      t < 0.24
        ? pair(palm, key + "1", smooth(-0.07, 0.18, t))
        : t < 0.61
          ? pair(key + "1", key + "2", smooth(0.31, 0.55, t))
          : pair(key + "2", key + "3", smooth(0.64, 0.85, t));
    const size =
      radius * (1 - 0.22 * t + 0.06 * bell((t - 0.44) / 0.08) - 0.34 * smooth(0.89, 0.985, t));
    return m.weld(at(t, size * Math.sin(a), size * Math.cos(a)), joint);
  };
  const rows =
    l === 0
      ? [-0.065, 0.11, 0.32, 0.44, 0.55, 0.67, 0.76, 0.88, 0.95, 0.985]
      : l === 1
        ? [-0.065, 0.16, 0.4, 0.54, 0.76, 0.93, 0.985]
        : [-0.065, 0.39, 0.74, 0.96];
  loft(m, n, rows, sample, s === 1);
  const end = l === 2 ? 0.96 : 0.985;
  cap(m, n, m.vertex(at(1, 0, 0), key + "3"), (u) => sample(u, end), s === 1);
}
