import type { Draft, Mesh, Skin, V } from "../../human/mesh";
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
  // Cap the elbow against upper-arm thickness on the leanest frames.
  const elbow = Math.min(30 + 0.21 * b, 0.7 * b + 6);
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

/** @param r - Rest frame. @param s - Side. @param ease - Sleeve thickness in mm.
 * @returns Sampling functions for the shoulder and the exposed armhole.
 * A shoulder turns the section plane through nearly 90 degrees. Its upper
 * edge travels out over the deltoid while the lower edge descends just a
 * few millimetres into the inside of the arm. Solve this once per draw. */
function shoulderChart(r: Frame, s: Side, ease: number) {
  const { armRoot, elbow, biceps: b } = r;
  const id = prefix(s);
  const radius = b + ease;
  // Lateral and medial edges meet the ordinary upper-arm sweep at t=0.6.
  // The small relief of the last two outer rows defines the deltoid notch.
  const end = along(armRoot, elbow, 0.6);
  const armpit = r.chest + ease;
  const high = r.y(644) + ease * 0.24;
  const low = r.y(480);
  const x = armRoot[0];
  // In the horizontal-arm pose the height of a point relative to
  // the shoulder is (dy*x + dx*y)/length. Solve for x at a chosen
  // height to keep the deltoid continuous for long and short arms.
  const dx = elbow[0] - x,
    dy = armRoot[1] - elbow[1];
  const outside = (y: number, amount: number) =>
    x + (Math.hypot(dx, dy) * radius * amount - dx * (y - armRoot[1])) / dy;
  const outerA = mix(high, end[1], 0.61),
    outerB = mix(high, end[1], 0.79);
  // [outer X, inner X, outer Y, inner Y, depth, upper-arm influence].
  const stations: readonly (readonly [number, number, number, number, number, number])[] = [
    [x - 0.31 * b, armpit + 2, high, low - 5, 1.05 * radius, 0.18],
    [x + 0.21 * radius, armpit + 5, high - 6, low - 10, 1.15 * radius, 0.36],
    [x + 0.77 * radius, armpit + 9, high - 23, low - 15, 1.19 * radius, 0.73],
    [x + 1.11 * radius, armpit + 13, high - 57, low - 22, 1.16 * radius, 0.91],
    [
      outside(outerA, 1.075),
      end[0] - 1.12 * radius,
      outerA,
      mix(low, end[1] - radius * 0.25, 0.56),
      1.05 * radius,
      1,
    ],
    [
      outside(outerB, 1.02),
      end[0] - 1.08 * radius,
      outerB,
      mix(low, end[1] - radius * 0.25, 0.8),
      radius,
      1,
    ],
  ];
  /** @param index - Station, fractional on close inspection.
   * @returns A closed section sampler. A quadratic B-spline rounds the
   * outer contour and interpolates skin weights with the same nonnegative
   * basis. Repeat the endpoints to avoid extrapolating across either join. */
  const ring = (index: number) => {
    const i = Math.round(index) - 1;
    const t = index - 1 - i;
    const row = stations[i];
    if (!row) throw Error("Missing shoulder station");
    const prev = stations[i - 1] ?? row,
      next = stations[i + 1] ?? row;
    const value = (k: 0 | 1 | 2 | 3 | 4 | 5) =>
      row[k] +
      (prev[k] - row[k]) * 0.5 * (0.5 - t) ** 2 +
      (next[k] - row[k]) * 0.5 * (0.5 + t) ** 2;
    const ox = value(0),
      ix = value(1),
      oy = value(2),
      iy = value(3),
      depth = value(4),
      bend = value(5);
    /** @param u - Turn about the arm. @returns Skin sample in asset metres. */
    return (u: number): readonly [V, Skin] => {
      const a = u * 2 * Math.PI,
        sn = Math.sin(a),
        cs = Math.cos(a);
      const v = (sn + 1) / 2;
      const pos = r.point([mix(ix, ox, v), mix(iy, oy, v), mix(-9, end[2], bend) + depth * cs], s);
      // Keep the shoulder apex on the clavicle during abduction. Below it,
      // blend into the upper arm while still following the exact armhole.
      const load = bend * (1 - 0.68 * Math.max(0, sn) * smooth(3.4, 1.7, index));
      const bone = id + "UpperArm";
      if (index < 3) {
        const [edge, source] = armhole(r, s, u);
        const at = along(edge, pos, Math.min(1, index * 0.37));
        if (typeof source === "string") return [at, pair(source, bone, load)];
        return [at, [...source.map(([key, w]) => [key, w * (1 - load)] as const), [bone, load]]];
      }
      return [pos, pair(id + "Shoulder", bone, load)];
    };
  };
  const first = ring(1);
  /** @param u - Turn about the arm. @returns Exposed shoulder boundary.
   * The tank uses up to 8 mm of the first strip as edging. Limit it to
   * half the strip at the tightest curve under the arm. */
  const boundEdge = (u: number): readonly [V, Skin] => {
    const edge = armhole(r, s, u);
    if (r.p.top !== "tank") return edge;
    const [a, skin] = edge;
    const [b] = first(u);
    const length = Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
    const allowance = r.point([8, 0, 0])[0];
    return [along(a, b, Math.min(0.5, allowance / length)), skin];
  };
  return { ring, boundEdge };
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
  if (p.top === "tank") {
    d.part(id + "Armhole", "Hem", "top", armhole(r, s, 0.25)[0], "shirtTrim", 2, (m, l) => {
      const { boundEdge } = shoulderChart(r, s, ease);
      loft(
        m,
        4 * panel(l),
        [false, true],
        (u, outer) => m.weld(...(outer ? boundEdge(u) : armhole(r, s, u))),
        s === 1,
      );
    });
  }
  d.part(
    upper,
    sleeve ? "Sleeve" : "UpperArm",
    sleeve ? "top" : "torso",
    r.point(r.armRoot, s),
    sleeve ? "shirt" : "skin",
    2,
    (m, l) => {
      const { ring, boundEdge } = shoulderChart(r, s, ease);
      const steps =
        l === 0 ? [1, 2, 2.5, 3, 3.5, 4, 4.5, 5, 6] : l === 1 ? [1, 2, 3, 4, 5, 6] : [2, 3, 4.5, 6];
      const rows = short ? [0.6] : l === 2 ? [0.6, 0.82, 1] : [0.6, 0.69, 0.78, 0.87, 0.94, 1];
      loft(
        m,
        4 * panel(l),
        [
          boundEdge,
          ...steps.map(ring),
          ...rows.map((t) => (u: number) => section(r, s, u, t, ease)),
        ],
        (u, sample) => m.weld(...sample(u)),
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
